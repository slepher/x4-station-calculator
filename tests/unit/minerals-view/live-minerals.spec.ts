// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useLiveProductionStore } from '@/store/useLiveProductionStore'
import { useGameDataStore } from '@/store/useGameDataStore'
import { useSaveBindingStore } from '@/store/useSaveBindingStore'
import { useSaveStore } from '@/store/useSaveStore'
import { useActiveViewStore } from '@/store/useActiveViewStore'
import { useProductionToolbarPresenter } from '@/components/empire/presenters/useProductionToolbarPresenter'
import { MINERAL_IDS } from '@/store/logic/mineralDependencies'
import { modules, wares, makeBinding, makeRecords, makeSaveArchive } from '../trade-auto-fill/fixtures'

vi.mock('@/db/saveArchiveDB', async importOriginal => ({ ...await importOriginal<typeof import('@/db/saveArchiveDB')>(), loadPlayerStationsFlatByArchiveId: vi.fn(() => new Promise(() => {})) }))

async function setup() {
  const game = useGameDataStore()
  game.isReady = true
  game.modulesMap = modules
  game.waresMap = wares
  const binding = useSaveBindingStore()
  const plan = makeBinding()
  plan.stationPlans[0]!.sectorMacro = 'wrong-plan-sector'
  binding.savedBindings.list = [plan]
  useActiveViewStore().activeBinding = 'g'
  binding.draftBinding = structuredClone(plan)
  const live = useLiveProductionStore()
  useSaveStore().selectedArchive = makeSaveArchive()
  await nextTick()
  live.playerStationRecords = makeRecords()
  live.selectStation('p')
  return { game, binding, live }
}

describe('live sector mineral source', () => {
  beforeEach(() => {
    localStorage.removeItem('x4_station_active_view')
  })
  it('distinguishes unknown, delayed known resources and known empty using the physical sector', async () => {
    const { game, binding, live } = await setup()
    expect(live.stationState!.missingMinerals).toEqual([])
    game.mapResources.sectors['wrong-plan-sector'] = { resources: MINERAL_IDS.map(ware => ({ ware })) } as any
    expect(live.stationState!.missingMinerals).toEqual([])
    game.mapResources.sectors.a = { resources: [{ ware: 'ore' }, { ware: 'silicon' }] } as any
    expect(live.stationState!.missingMinerals).toEqual(['ice', 'hydrogen', 'helium', 'methane'])
    game.mapResources.sectors.a = { resources: [] } as any
    expect(live.stationState!.missingMinerals).toEqual([...MINERAL_IDS])
    const records = makeRecords()
    records[0]!.sectorMacro = 'b'
    live.playerStationRecords = records
    expect(live.stationState!.missingMinerals).toEqual([])
    game.mapResources.sectors.b = { resources: [{ ware: 'methane' }] } as any
    expect(live.stationState!.missingMinerals).toEqual(MINERAL_IDS.filter(id => id !== 'methane'))
    const before = JSON.stringify(binding.draftBinding)
    useProductionToolbarPresenter(live).emits.toggleMineral('ore')
    expect(JSON.stringify(binding.draftBinding)).toBe(before)
    expect(binding.draftBinding!.stationPlans[0]).not.toHaveProperty('minerals')
    expect(binding.draftBinding!.stationPlans[0]).not.toHaveProperty('missingMinerals')
  })

  it('switches virtual station sectors without using blueprint flags or persisting derived fields', async () => {
    const { game, binding, live } = await setup()
    const virtual = { ...binding.draftBinding!.stationPlans[0]!, id: 'virtual', saveStationCode: undefined, sectorMacro: 'v' }
    binding.draftBinding!.stationPlans.push(virtual)
    game.mapResources.sectors.v = { resources: [{ ware: 'ice' }] } as any
    live.selectStation('virtual')
    expect(live.stationState!.missingMinerals).toEqual(MINERAL_IDS.filter(id => id !== 'ice'))
    delete binding.draftBinding!.stationPlans[1]!.sectorMacro
    expect(live.stationState!.missingMinerals).toEqual([])
    live.selectStation('p')
    expect(live.stationState!.missingMinerals).toEqual([])
    expect(JSON.stringify(binding.draftBinding)).not.toContain('missingMinerals')
    expect(JSON.stringify(binding.draftBinding)).not.toContain('minerals')
  })
})
