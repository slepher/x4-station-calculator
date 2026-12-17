import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBlueprintProductionStore } from '@/store/useBlueprintProductionStore'
import { useLogicFlowStore } from '@/store/useLogicFlowStore'
import { useGameDataStore } from '@/store/useGameDataStore'
import { useSaveBindingStore } from '@/store/useSaveBindingStore'
import { useSaveStore } from '@/store/useSaveStore'
import { useActiveViewStore } from '@/store/useActiveViewStore'
import { useLiveProductionStore } from '@/store/useLiveProductionStore'
import { getLogicFlowGroupDisplayName } from '@/store/logic/logicFlowGroupName'
import { useX4I18n } from '@/utils/UseX4I18n'
import { useAppDialogPresenter } from './useAppDialogPresenter'

export function useLoadBlueprintPlanPresenter() {
  const { t } = useI18n()
  const { translateModule } = useX4I18n()
  const store = useBlueprintProductionStore()
  const gameData = useGameDataStore()
  const { requestConfirmation } = useAppDialogPresenter()
  const plans = computed(() => store.savedEmpires.list.map(plan => ({
    id: plan.id,
    name: plan.name,
    updatedAt: plan.stations.length === 0 ? 0 : Math.max(...plan.stations.map(station => station.lastUpdated)),
    stationCount: plan.stations.length,
    stations: plan.stations.slice(0, 2).map(station => ({
      id: station.id,
      name: station.name,
      description: [...station.modules].sort((a, b) => b.count - a.count).slice(0, 3).map(module => {
        const info = gameData.localizedModulesMap[module.id]
        return `${module.count} x ${info ? translateModule(info) : module.id}`
      }).join(', ') + (station.modules.length > 3 ? '...' : '')
    }))
  })))
  function load(id: string) {
    if (!store.savedEmpires.list.some(plan => plan.id === id)) return false
    store.loadEmpire(id)
    return true
  }
  async function remove(id: string) {
    const plan = store.savedEmpires.list.find(plan => plan.id === id)
    if (!plan) return
    if (await requestConfirmation({ title: t('planning.action_delete'), message: t('planning.confirm_delete_plan'), name: plan.name, confirmLabel: t('planning.action_delete') })) {
      store.deleteEmpire(id)
    }
  }
  return { plans, load, remove }
}

export function useLoadFlowPlanPresenter() {
  const { t } = useI18n()
  const store = useLogicFlowStore()
  const gameData = useGameDataStore()
  const { requestConfirmation } = useAppDialogPresenter()
  const plans = computed(() => store.savedPlans.list.map(plan => {
    const names = plan.groups.map(group => getLogicFlowGroupDisplayName(group, gameData.getWareDisplayName))
    return {
      id: plan.id, name: plan.name, updatedAt: plan.lastUpdated,
      groupCount: plan.groups.length,
      nodeCount: plan.groups.reduce((total, group) => total + group.nodes.length, 0),
      description: names.slice(0, 3).join(', ') + (names.length > 3 ? '...' : '')
    }
  }))
  async function load(id: string) {
    const plan = store.savedPlans.list.find(plan => plan.id === id)
    if (!plan) return false
    const activeId = store.savedPlans.activeId
    if (store.isDirty && store.groups.length > 0) {
      const accepted = await requestConfirmation({
        title: t('planning.action_load_plan'), message: t('planning.confirm_load_with_unsaved'),
        name: plan.name, confirmLabel: t('planning.action_load_plan'), tone: 'primary'
      })
      if (!accepted || store.savedPlans.activeId !== activeId) return false
    }
    // Resolve by identity again: modal confirmation is asynchronous, unlike window.confirm.
    const index = store.savedPlans.list.findIndex(plan => plan.id === id)
    if (index < 0) return false
    store.loadPlan(index)
    return true
  }
  async function remove(id: string) {
    const plan = store.savedPlans.list.find(plan => plan.id === id)
    if (!plan) return
    if (!await requestConfirmation({ title: t('planning.action_delete'), message: t('planning.confirm_delete_plan'), name: plan.name, confirmLabel: t('planning.action_delete') })) return
    const index = store.savedPlans.list.findIndex(plan => plan.id === id)
    if (index >= 0) store.deletePlan(index)
  }
  return { plans, load, remove }
}

export function useLoadLivePlanPresenter() {
  const { t } = useI18n()
  const store = useSaveBindingStore()
  const saves = useSaveStore()
  const activeView = useActiveViewStore()
  const live = useLiveProductionStore()
  const { requestConfirmation } = useAppDialogPresenter()
  const hasArchive = (id: string) => saves.archives.get(id)?.saves.some(save => save.isValid) === true
  const plans = computed(() => store.savedBindings.list.map(binding => ({
    id: binding.gameGuid,
    name: binding.bindingName ? binding.bindingName : binding.gameGuid.slice(0, 8),
    updatedAt: binding.updatedAt, groupCount: binding.groups.length, stationCount: binding.stationPlans.length,
    canLoad: hasArchive(binding.gameGuid)
  })))
  async function load(id: string) {
    if (!hasArchive(id)) return false
    await live.activateBinding(id)
    return true
  }
  async function remove(id: string) {
    const plan = plans.value.find(plan => plan.id === id)
    if (!plan) return
    if (!await requestConfirmation({ title: t('planning.action_delete'), message: t('planning.confirm_delete_binding'), name: plan.name, confirmLabel: t('planning.action_delete') })) return
    const index = store.savedBindings.list.findIndex(binding => binding.gameGuid === id)
    if (index < 0) return
    store.savedBindings.list.splice(index, 1)
    store.writeState()
    if (store.activeGameGuid === id) {
      activeView.activeBinding = null
      activeView.activeBindingStation = null
      store.clearDraft()
    }
  }
  return { plans, load, remove }
}
