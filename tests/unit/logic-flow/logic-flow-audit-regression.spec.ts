/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useLogicFlowStore } from '@/store/useLogicFlowStore'
import { useGameDataStore } from '@/store/useGameDataStore'
import { computed, ref } from 'vue'
import { useBuildFlowPresenter } from '@/components/logic-flow/presenters/useBuildFlowPresenter'

vi.mock('@/i18n', () => ({
  default: { global: { locale: { value: 'en' }, t: (key: string) => key, te: () => false } },
  loadLanguageAsync: vi.fn(), setGameFolderName: vi.fn()
}))

let store: ReturnType<typeof useLogicFlowStore>
let data: ReturnType<typeof useGameDataStore>
beforeEach(async () => {
  setActivePinia(createPinia())
  data = useGameDataStore()
  await data.initialize()
  store = useLogicFlowStore()
  store.clearAllGroups()
})

const node = (group: typeof store.groups[number], wareId: string) => {
  const result = group.nodes.find(n => n.wareId === wareId)
  expect(result, wareId).toBeDefined()
  return result!
}
const signature = (group: typeof store.groups[number]) => group.nodes.map(n => ({
  wareId: n.wareId, moduleId: n.moduleId, source: n.source, isRoot: n.isRoot
})).sort((a, b) => a.wareId.localeCompare(b.wareId))

describe('LF-01 independent promoted production targets', () => {
  it.each([false, true])('retains promoted microchips and upstream after removing claytronics (reload=%s)', (reload) => {
    let group = store.addGroup('industrial', 'default')
    store.expandUpstream(group.id, 'claytronics', 'manual', 'default')
    store.promoteNode(group.id, node(group, 'microchips').id)
    const before = signature(group)
    if (reload) {
      expect(store.saveCurrentPlan('LF-01')).toBe(true)
      store.loadPlan(store.savedPlans.list.findIndex(p => p.id === store.savedPlans.activeId))
      group = store.groups[0]!
      expect(signature(group)).toEqual(before)
    }
    store.removeNode(group.id, node(group, 'claytronics').id)
    expect(group.nodes.map(n => n.wareId).sort()).toEqual(['energycells', 'microchips', 'silicon', 'siliconwafers'])
    expect(node(group, 'microchips')).toMatchObject({ source: 'manual', isRoot: true, isAuto: false })
    // Removing the independent target then clears its ordinary auto upstream too.
    store.removeNode(group.id, node(group, 'microchips').id)
    expect(group.nodes).toEqual([])
  })

  it('retains shared upstream and clears exclusive auto dependencies', () => {
    const group = store.addGroup('industrial', 'default')
    store.expandUpstream(group.id, 'hullparts', 'manual', 'default')
    const original = signature(group)
    store.expandUpstream(group.id, 'advancedcomposites', 'manual', 'default')
    store.removeNode(group.id, node(group, 'advancedcomposites').id)
    expect(signature(group)).toEqual(original)
    store.removeNode(group.id, node(group, 'hullparts').id)
    expect(group.nodes).toEqual([])
  })
})

it('LF-02 keeps archive-only content reachable and hides truly empty content', () => {
  const presenter = useBuildFlowPresenter({
    lineCards: computed(() => store.buildFlowLineCards),
    buildFlowGroups: computed(() => store.buildFlowGroups),
    archivedLineCards: computed(() => store.buildFlowArchivedLineCards),
    assignments: ref([]), isDragging: computed(() => false), archivedGroupIds: ref([]),
    bindAssignment: vi.fn(), unbindAssignment: vi.fn(), startBuildFlowDrag: vi.fn(), stopBuildFlowDrag: vi.fn(),
    archiveGroup: store.archiveBuildFlowGroup, unarchiveGroup: store.unarchiveBuildFlowGroup
  })
  expect(presenter.hasContent.value).toBe(false)
  const group = store.addGroup('industrial', 'default')
  store.expandUpstream(group.id, 'hullparts', 'manual', 'default')
  expect(presenter.hasContent.value).toBe(true)
  presenter.archiveGroup(group.id)
  expect(presenter.lineCards.value).toEqual([])
  expect(presenter.archivedLineCards.value.map(c => c.groupId)).toEqual([group.id])
  expect(presenter.hasContent.value).toBe(true)
  presenter.unarchiveGroup(group.id)
  expect(presenter.lineCards.value.map(c => c.groupId)).toEqual([group.id])
  store.removeGroup(group.id)
  expect(presenter.hasContent.value).toBe(false)
})

it('LF-03 independently characterizes energy demand, hidden edges and reload reconstruction', () => {
  const group = store.addGroup('industrial', 'default', undefined, false)
  store.expandUpstream(group.id, 'hullparts', 'manual', 'default')
  store.expandUpstream(group.id, 'computronicsubstrate', 'manual', 'terran')
  expect(group.nodes.filter(n => n.wareId === 'energycells')).toHaveLength(2)
  store.removeNode(group.id, node(group, 'computronicsubstrate').id)
  const energy = group.nodes.filter(n => n.wareId === 'energycells')
  expect(energy.map(n => n.lineage).sort()).toEqual(['default', 'terran'])
  expect(energy.every(n => n.source === 'auto' && !n.isRoot)).toBe(true)
  const consumers = group.nodes.filter(n => n.moduleId && data.modulesMap[n.moduleId]?.inputs.energycells !== undefined)
  expect(consumers.map(n => n.wareId).sort()).toEqual(['graphene', 'hullparts', 'refinedmetals'])
  expect(consumers.every(n => n.lineage === 'default')).toBe(true)
  expect(store.isNodeDepended(group.id, 'energycells')).toBe(true)
  console.info('LF-03 dependency evidence', JSON.stringify({ energy, consumers }))
  store.saveCurrentPlan('LF-03')
  const saved = store.savedPlans.list.find(p => p.id === store.savedPlans.activeId)!
  expect(saved.groups[0]!.nodes).toEqual([{ module: node(group, 'hullparts').moduleId }])
  store.loadPlan(store.savedPlans.list.indexOf(saved))
  expect(store.groups[0]!.nodes.filter(n => n.wareId === 'energycells').map(n => n.lineage)).toEqual(['default'])
})
