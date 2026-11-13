// @vitest-environment jsdom
import { createPinia, defineStore, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBlueprintProductionStore } from '@/store/useBlueprintProductionStore'
import { useActiveViewStore } from '@/store/useActiveViewStore'
import { buildExportPayload, normalizeImportPayload, prepareImportPayload, applyImportPayload } from '@/store/logic/importExport'
import { useEmpireDataStore } from '@/store/useEmpireDataStore'
import type { X4Module, X4Ware } from '@/types/x4'

vi.mock('@/store/useGameDataStore', () => ({ useGameDataStore: () => useTestGame() }))

const STORAGE = 'blueprint-save-identity-unit'
const ENERGY = 'module_gen_prod_energycells_01'
const energy = {
  id: ENERGY, macroId: ENERGY, name: 'Energy', type: 'production', race: 'argon', dlc_tag: 'base',
  outputs: { energycells: 3000 }, inputs: {}, buildCost: { hullparts: 2 }, buildTime: 5,
  workforce: { needed: 0, capacity: 0, maxBonus: 0 }
} as X4Module
const wares = Object.fromEntries(['energycells', 'hullparts'].map((id, index) => [id, {
  id, name: id, tier: index, transport: 'container', volume: 2, price: 10, minPrice: 10, maxPrice: 10
}])) as Record<string, X4Ware>
const useTestGame = defineStore('blueprint-save-identity-game', {
  state: () => ({
    isReady: true, modulesMap: { [ENERGY]: energy }, modulesByMacroId: { [ENERGY]: energy },
    waresMap: wares, workforceConsumptionMap: {}, enforceDlcActivation: false, activeDlcs: [],
    maps: { sectors: {} }, mapResources: { sectors: {} }
  }),
  actions: {
    async initialize() {},
    isDlcActive() { return true },
    getStorageKey() { return STORAGE },
    findModuleForWare() { return null }
  }
})

function existingEmpire() {
  const store = useBlueprintProductionStore()
  const view = useActiveViewStore()
  store.createEmpire('A', 'First')
  store.updateStationModules(store.activeStationId!, [{ id: ENERGY, count: 1 }])
  store.saveEmpire()
  store.loadEmpire(store.activeEmpire!.id)
  store.selectStation(store.activeEmpire!.stations[0]!.id)
  return { store, view, original: JSON.parse(JSON.stringify(store.activeEmpire)) }
}

async function reopen() {
  setActivePinia(createPinia())
  const view = useActiveViewStore()
  await view.init()
  const store = useBlueprintProductionStore()
  await store.initialize()
  return { store, view }
}

describe('blueprint mineral markers', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', window.localStorage)
    localStorage.removeItem(STORAGE)
    localStorage.removeItem('x4_station_active_view')
    setActivePinia(createPinia())
  })

  it('defaults to all available, isolates stations, timestamps edits without recomputing', () => {
    const store = useBlueprintProductionStore()
    store.createEmpire('A', 'First')
    const first = store.activeStationId!
    const second = store.createStation('Second')!
    store.selectStation(first)
    expect(store.stationState!.missingMinerals).toEqual([])
    const cache = store.planningDerivedMap!.getCache(first)
    const upsert = vi.spyOn(store.planningDerivedMap!, 'upsertStation')
    vi.spyOn(Date, 'now').mockReturnValue(9999999999999)
    store.toggleMineral('ore')
    store.toggleMineral('methane')
    expect(store.stationState!.missingMinerals).toEqual(['ore', 'methane'])
    expect(store.activeStation!.lastUpdated).toBe(9999999999999)
    expect(store.isDirty).toBe(true)
    expect(upsert).not.toHaveBeenCalled()
    expect(store.planningDerivedMap!.getCache(first)).toBe(cache)
    store.selectStation(second)
    expect(store.stationState!.missingMinerals).toEqual([])
    store.selectStation(first)
    store.toggleMineral('ore')
    expect(store.stationState!.missingMinerals).toEqual(['methane'])
    vi.restoreAllMocks()
  })
  it('writes V5 normalization as V6 on initialize, preserves edits on refresh and copy', async () => {
    const { store } = existingEmpire()
    const raw = JSON.parse(localStorage.getItem(STORAGE)!)
    raw.version = 5
    raw.list[0].stations[0].minerals = ['Ore']
    delete raw.list[0].stations[0].missingMinerals
    localStorage.setItem(STORAGE, JSON.stringify(raw))
    const restored = await reopen()
    const stationId = restored.store.activeEmpire!.stations[0]!.id
    restored.store.selectStation(stationId)
    expect(restored.store.isDirty).toBe(false)
    expect(restored.store.stationState!.missingMinerals).toEqual([])
    const disk = JSON.parse(localStorage.getItem(STORAGE)!)
    expect(disk.version).toBe(6)
    expect(disk.list[0].stations[0]).not.toHaveProperty('minerals')
    restored.store.toggleMineral('ore')
    restored.store.toggleMineral('methane')
    expect(restored.store.isDirty).toBe(true)
    restored.store.saveEmpire()
    expect(restored.store.isDirty).toBe(false)
    const refreshed = await reopen()
    refreshed.store.selectStation(stationId)
    expect(refreshed.store.stationState!.missingMinerals).toEqual(['ore', 'methane'])
    const copy = refreshed.store.duplicateStation(stationId)!
    expect(refreshed.store.activeEmpire!.stations.find(s => s.id === copy)!.missingMinerals).toEqual(['ore', 'methane'])
    refreshed.store.saveEmpireAs('Copy empire')
    expect(refreshed.store.activeEmpire!.stations.every(s => s.missingMinerals!.join() === 'ore,methane')).toBe(true)
    const empireCopy = useEmpireDataStore().duplicateEmpire(refreshed.store.activeEmpire!.id)!
    expect(empireCopy.stations[0]!.missingMinerals).toEqual(['ore', 'methane'])
    expect(store.activeEmpire).not.toBeNull()
  })

  it('loadData stays read-only and export/import retains new fields, even in old envelopes', async () => {
    const { store } = existingEmpire()
    store.toggleMineral('ore')
    store.toggleMineral('methane')
    store.saveEmpire()
    const exported = buildExportPayload(store.savedEmpires, { version: 3, activeId: null, list: [] }, { version: 5, activeShipId: null, activeBlueprintId: null, ships: [] } as any)
    expect(exported.data.x4_empire_data.version).toBe(6)
    exported.data.x4_empire_data.version = 5
    const normalized = normalizeImportPayload(exported)
    const game = useTestGame() as any
    const prepared = prepareImportPayload(normalized, game, {} as any)
    const empire = prepared.preparedModules.x4_empire_data as any
    expect(empire.list[0].stations[0].missingMinerals).toEqual(['ore', 'methane'])
    const write = vi.spyOn(Storage.prototype, 'setItem')
    store.loadData(empire)
    expect(write).not.toHaveBeenCalled()
    expect(store.isDirty).toBe(false)
    await applyImportPayload({ payload: normalized, preparedPayload: prepared, blueprintStore: store, selectedModules: { x4_empire_data: true }, mode: 'overwrite', gameDataStore: game, shipBuildStore: {} } as any)
    expect(JSON.parse(localStorage.getItem(STORAGE)!).list[0].stations[0].missingMinerals).toEqual(['ore', 'methane'])
    expect(JSON.parse(localStorage.getItem(STORAGE)!).version).toBe(6)
    write.mockRestore()
  })

  it('derives actual station warnings from the production cache and refreshes lock boundaries', () => {
    const game = useTestGame() as any
    for (const [id, inputs, outputs] of [['refinery', { ore: 10 }, { metal: 10 }], ['factory', { metal: 10 }, { product: 10 }]] as const) {
      game.modulesMap[id] = { ...energy, id, macroId: id, inputs, outputs }
    }
    for (const id of ['ore', 'metal', 'product']) game.waresMap[id] = { ...wares.hullparts, id }
    const store = useBlueprintProductionStore()
    store.createEmpire('Actual chain', 'A')
    store.updateStationModules(store.activeStationId!, [{ id: 'refinery', count: 1 }, { id: 'factory', count: 1 }])
    expect(store.stationState!.productionFlows.some(f => f.wareId === 'product')).toBe(true)
    store.toggleMineral('ore')
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['metal', 'ore', 'product'])
    store.activeStation!.lockedWares = ['metal']
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['metal', 'ore'])
    store.activeStation!.lockedWares = []
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['metal', 'ore', 'product'])
    store.toggleMineral('ore')
    expect(store.stationState!.mineralDependentWareIds).toEqual([])
  })

  it('warns on a locked automatic intermediate after the real lock action removes its producer', () => {
    const game = useTestGame() as any
    game.modulesMap.refinery = { ...energy, id: 'refinery', macroId: 'refinery', inputs: { methane: 10 }, outputs: { graphene: 10 } }
    game.modulesMap.factory = { ...energy, id: 'factory', macroId: 'factory', inputs: { graphene: 10 }, outputs: { product: 10 } }
    for (const id of ['methane', 'graphene', 'product']) game.waresMap[id] = { ...wares.hullparts, id }
    const store = useBlueprintProductionStore()
    store.createEmpire('Locked auto chain', 'A')
    store.updateStationModules(store.activeStationId!, [{ id: 'factory', count: 1 }])
    expect(store.stationState!.autoIndustryModules.some(m => m.id === 'refinery')).toBe(true)
    store.toggleMineral('methane')
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['graphene', 'methane', 'product'])
    expect(store.wareRuleActions.toggleWareLock('graphene').ok).toBe(true)
    expect(store.stationState!.autoIndustryModules.some(m => m.id === 'refinery')).toBe(false)
    expect(store.stationState!.productionFlows.find(f => f.wareId === 'graphene')!.production).toBe(0)
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['graphene', 'methane'])
    store.toggleMineral('methane')
    expect(store.stationState!.mineralDependentWareIds).toEqual([])
    store.toggleMineral('methane')
    expect(store.wareRuleActions.toggleWareLock('graphene').ok).toBe(true)
    expect(store.stationState!.mineralDependentWareIds.sort()).toEqual(['graphene', 'methane', 'product'])
  })

})
