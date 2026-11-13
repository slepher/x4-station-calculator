// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import i18n from '@/i18n'
import { useGameDataStore } from '@/store/useGameDataStore'
import { useProductionWareflowPresenter } from '@/components/empire/presenters/useProductionWareflowPresenter'
import StationWareFlowsDashboard from '@/components/empire/StationWareFlowsDashboard.vue'
import StationWareFlow from '@/components/empire/StationWareFlow.vue'
import StationAllocationRow from '@/components/empire/StationAllocationRow.vue'
import StationCargoOnlyRow from '@/components/empire/StationCargoOnlyRow.vue'
import FavoriteButton from '@/components/common/FavoriteButton.vue'
import LockButton from '@/components/common/LockButton.vue'
import { MINERAL_IDS } from '@/store/logic/mineralDependencies'
import { DEFAULT_STATION_SETTINGS } from '@/store/state/stationSettings'

vi.mock('@/utils/UseX4I18n', () => ({ useX4I18n: () => ({ translateWare: (w: any) => w.name }) }))

function setup(mode = 'planning', viewMode = 'quantity') {
  const ids = [...MINERAL_IDS, 'product', 'food']
  useGameDataStore().waresMap = Object.fromEntries(ids.map(id => [id, { id, name: id }])) as any
  const flow = (wareId: string) => ({ wareId, production: 1, consumption: 2, netRate: -1, orderIndex: 0, tier: 1, transportType: 'container', unitVolume: 1, netVolume: -1, transportDemand: 1, netValue: -2, totalOccupiedVolume: 2, totalOccupiedCount: 2, totalOccupiedConsumptionCount: 2, contributions: [{ id: 'factory', class: 'module', type: 'production', count: 1, amount: 1, bonusPercent: 0, name: 'factory', valueContribution: 1, volumeContribution: 1, transportContribution: 1 }] })
  const store = reactive({
    session: { workbenchMode: 'station', mode, visualMode: mode, wareflowViewMode: viewMode },
    stationState: {
      entityType: 'station', mineralDependentWareIds: [...MINERAL_IDS, 'product'], missingMinerals: [...MINERAL_IDS],
      productionFlows: [], derivedProductionFlows: ids.map(flow), settings: { ...DEFAULT_STATION_SETTINGS },
      warePriorityLevels: {}, empireGaps: { operations: [{ wareId: 'ore', id: 'ore', netRate: -2, netValue: -4, tier: 0, disableAdd: true, disableRemove: true, contributions: [] }], supply: [] }, archiveProducedWareIds: mode === 'live' ? ['product'] : []
    },
    allocationVolumeGroups: [{ key: 'container', items: ids.map(wareId => ({ wareId, name: wareId, currentCount: 1, targetCount: 2, recommendedCount: 3, scaleMaxCount: 3, detailSections: [], hasArchiveStation: mode === 'live' })), currentTotalVolume: 8, targetTotalVolume: 16, recommendedTotalVolume: 24, hasArchiveStation: mode === 'live' }],
    allocationCargoOnlyItems: [{ wareId: 'ore', name: 'cargo ore', tier: 0, currentCount: 10, targetCount: 20 }],
    settingActions: {}, moduleActions: {}, updateWareflowViewMode: vi.fn(),
    wareRuleActions: { isWareLocked: () => false, getResolvedLevel: () => 1, isWareOperable: (id: string) => id !== 'product', isPlannedWare: () => false, toggleWareLock: vi.fn(), toggleWarePriority: vi.fn() }
  })
  const presenter = useProductionWareflowPresenter(store as any)
  const p = presenter.props
  const wrapper = mount(StationWareFlowsDashboard, {
    props: { visualMode: mode, viewMode, singleBerthThroughputText: null, useAllocationVolumeView: p.useAllocationVolumeView.value, productionFlows: p.derivedProductionFlows.value, allocationVolumeGroups: p.allocationVolumeGroups.value, allocationCargoOnlyItems: p.allocationCargoOnlyItems.value, warePriorityLevels: {}, settings: p.settings.value, empireGaps: p.empireGaps.value, isMineralAffected: p.isMineralAffected, showWareActions: p.showWareActions, isWareLocked: p.isWareLocked, getResolvedLevel: p.getResolvedLevel, isWareOperable: p.isWareOperable, isPlannedWare: p.isPlannedWare, onToggleWareLock: p.onToggleWareLock, onToggleWarePriority: p.onToggleWarePriority } as any,
    global: { plugins: [i18n], stubs: { tippy: { template: '<div><slot /></div>' } } }
  })
  return { wrapper, store, presenter }
}

describe('mineral name and action presentation', () => {
  it.each(['quantity', 'economy', 'volume', 'transport'])('uses name-only warnings and empty action rails in %s for blueprint and live', async view => {
    for (const mode of ['planning', 'live']) {
      const { wrapper, store } = setup(mode, view)
      const rows = view === 'volume' ? wrapper.findAllComponents(StationAllocationRow) : wrapper.findAllComponents(StationWareFlow)
      expect(rows).toHaveLength(8)
      for (const row of rows) {
        const id = view === 'volume' ? row.props('wareId') : row.props('resourceId')
        if (MINERAL_IDS.some(mineral => mineral === id)) {
          expect(row.find('.header-name').classes()).toContain('mineral-affected')
          const rail = row.find('.flow-action-rail')
          expect(rail.exists()).toBe(true)
          expect(rail.element.children).toHaveLength(0)
          expect(rail.findAll('button, [tabindex], tippy, .favorite-btn, .lock-btn')).toHaveLength(0)
          await rail.trigger('click')
        } else {
          expect(row.findComponent(FavoriteButton).exists()).toBe(true)
          expect(row.findComponent(LockButton).exists()).toBe(true)
          expect(row.findComponent(LockButton).props('disabled')).toBe(id === 'product')
          expect(row.find('.header-name').classes().includes('mineral-affected')).toBe(id === 'product')
        }
      }
      expect(store.wareRuleActions.toggleWarePriority).not.toHaveBeenCalled()
      expect(store.wareRuleActions.toggleWareLock).not.toHaveBeenCalled()
      const product = rows.find(row => (view === 'volume' ? row.props('wareId') : row.props('resourceId')) === 'product')!
      if (view === 'quantity' || view === 'economy') expect(product.find('.value').classes()).toContain('value-neg')
      const numericalText = product.findAll('.value, .recommended-count, .bar-text').map(node => node.text())
      store.stationState.mineralDependentWareIds = []
      await nextTick()
      expect(product.find('.header-name').classes()).not.toContain('mineral-affected')
      expect(product.findAll('.value, .recommended-count, .bar-text').map(node => node.text())).toEqual(numericalText)
      if (view === 'volume') {
        const cargo = wrapper.findComponent(StationCargoOnlyRow)
        expect(cargo.find('.mineral-affected').exists()).toBe(false)
        expect(cargo.findAllComponents(FavoriteButton)).toHaveLength(0)
        expect(cargo.find('.flow-action-spacer').exists()).toBe(true)
      }
      wrapper.unmount()
    }
  })

  it('updates warning context, excludes aggregate and gap rows, and preserves non-mineral actions', async () => {
    const { wrapper, store, presenter } = setup()
    expect(presenter.props.isMineralAffected('product')).toBe(true)
    store.session.workbenchMode = 'transit'
    expect(presenter.props.isMineralAffected('product')).toBe(false)
    store.session.workbenchMode = 'station'
    store.stationState.settings.showEmpireGaps = true
    await wrapper.setProps({ settings: { ...store.stationState.settings, showEmpireGaps: true } })
    expect(wrapper.find('.empire-gap-group .mineral-affected').exists()).toBe(false)
    const food = wrapper.findAllComponents(StationWareFlow).find(row => row.props('resourceId') === 'food')!
    await food.find('.favorite-btn').trigger('click')
    await food.find('.lock-btn').trigger('click')
    expect(store.wareRuleActions.toggleWarePriority).toHaveBeenCalledWith('food')
    expect(store.wareRuleActions.toggleWareLock).toHaveBeenCalledWith('food')
    wrapper.unmount()
  })
})
