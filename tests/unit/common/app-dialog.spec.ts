// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import AppDialogHost from '@/components/common/AppDialogHost.vue'
import { useAppDialogPresenter } from '@/components/common/presenters/useAppDialogPresenter'
import { useLoadFlowPlanPresenter, useLoadBlueprintPlanPresenter, useLoadLivePlanPresenter } from '@/components/common/presenters/useLoadPlanPresenters'

const mocks = vi.hoisted(() => ({ flow: null as any, blueprint: null as any, binding: null as any, active: null as any, live: null as any }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/store/useLogicFlowStore', () => ({ useLogicFlowStore: () => mocks.flow }))
vi.mock('@/store/useGameDataStore', () => ({ useGameDataStore: () => ({ getWareDisplayName: (id: string) => id }) }))
vi.mock('@/store/useBlueprintProductionStore', () => ({ useBlueprintProductionStore: () => mocks.blueprint }))
vi.mock('@/store/useSaveBindingStore', () => ({ useSaveBindingStore: () => mocks.binding }))
vi.mock('@/store/useSaveStore', () => ({ useSaveStore: () => ({ archives: new Map() }) }))
vi.mock('@/store/useActiveViewStore', () => ({ useActiveViewStore: () => mocks.active }))
vi.mock('@/store/useLiveProductionStore', () => ({ useLiveProductionStore: () => mocks.live }))
vi.mock('@/utils/UseX4I18n', () => ({ useX4I18n: () => ({ translateModule: (module: { id: string }) => module.id }) }))

const options = { title: 'Delete plan', message: 'Remove this plan?', name: 'Target', confirmLabel: 'Delete' }
const ui = useAppDialogPresenter()
let wrapper: VueWrapper
let opener: HTMLButtonElement
beforeEach(() => {
  opener = document.createElement('button')
  document.body.append(opener)
  opener.focus()
  wrapper = mount(AppDialogHost, { attachTo: document.body, global: { stubs: { teleport: true } } })
  mocks.flow = reactive({
    isDirty: true, groups: [{ id: 'working-group' }],
    savedPlans: { activeId: 'working', list: [{ id: 'first', name: 'First', groups: [] }, { id: 'target', name: 'Target', groups: [] }] },
    loadPlan: vi.fn(), deletePlan: vi.fn()
  })
  mocks.blueprint = reactive({ savedEmpires: { list: [{ id: 'empire', name: 'Empire', stations: [] }] }, deleteEmpire: vi.fn(), loadEmpire: vi.fn() })
  mocks.binding = reactive({
    savedBindings: { list: [{ gameGuid: 'binding', bindingName: 'Binding', updatedAt: 1, groups: [], stationPlans: [] }] },
    activeGameGuid: 'binding', writeState: vi.fn(), clearDraft: vi.fn()
  })
  mocks.active = reactive({ activeBinding: 'binding', activeBindingStation: 'station' })
  mocks.live = { activateBinding: vi.fn() }
})
afterEach(() => { wrapper.unmount(); ui.cancel(); opener.remove() })

describe('internal dialogs', () => {
  it('defaults to cancel, blocks duplicate requests, traps focus and restores the opener', async () => {
    const result = ui.requestConfirmation(options)
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('[data-testid="confirm-dialog-cancel"]').element)
    expect(await ui.requestConfirmation({ ...options, name: 'Other' })).toBe(false)
    expect(wrapper.text()).toContain('Target')
    const buttons = wrapper.findAll('button')
    ;(buttons[0]!.element as HTMLButtonElement).focus()
    await buttons[0]!.trigger('keydown', { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(buttons.at(-1)!.element)
    await buttons.at(-1)!.trigger('keydown', { key: 'Tab' })
    expect(document.activeElement).toBe(buttons[0]!.element)
    await wrapper.get('[data-testid="confirm-dialog-cancel"]').trigger('click')
    expect(await result).toBe(false)
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('resolves confirmation only on confirm, and Escape cancels', async () => {
    const accepted = ui.requestConfirmation(options)
    await nextTick()
    await wrapper.get('[data-testid="confirm-dialog-confirm"]').trigger('click')
    expect(await accepted).toBe(true)
    const cancelled = ui.requestConfirmation(options)
    await nextTick()
    await wrapper.get('[data-testid="confirm-dialog-cancel"]').trigger('keydown', { key: 'Escape' })
    expect(await cancelled).toBe(false)
  })

  it('prefills names, rejects blank input without closing, and trims a submitted name', async () => {
    const result = ui.requestText({ ...options, initialValue: 'Old name', inputLabel: 'Name', emptyError: 'Name required', tone: 'primary' })
    await nextTick()
    const input = wrapper.get('input')
    expect(document.activeElement).toBe(input.element)
    expect((input.element as HTMLInputElement).value).toBe('Old name')
    await input.setValue('   ')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.get('[role="alert"]').text()).toBe('Name required')
    expect(ui.dialog.value).not.toBeNull()
    await input.setValue('  Renamed  ')
    await input.trigger('keydown', { key: 'Enter' })
    expect(await result).toBe('Renamed')
  })

  it('cancels an outstanding rename when the host is removed', async () => {
    const result = ui.requestText({ ...options, initialValue: 'Old', inputLabel: 'Name', emptyError: 'Required' })
    wrapper.unmount()
    expect(await result).toBeNull()
  })
})

describe('asynchronous plan actions', () => {
  it('keeps blueprint plans on cancel and deletes the named plan only after confirmation', async () => {
    const plans = useLoadBlueprintPlanPresenter()
    const cancelled = plans.remove('empire')
    expect(ui.dialog.value?.name).toBe('Empire')
    ui.cancel()
    await cancelled
    expect(mocks.blueprint.deleteEmpire).not.toHaveBeenCalled()
    const accepted = plans.remove('empire')
    ui.accept()
    await accepted
    expect(mocks.blueprint.deleteEmpire).toHaveBeenCalledWith('empire')
  })

  it('preserves live bindings on cancel and clears active context only after confirmed deletion', async () => {
    const plans = useLoadLivePlanPresenter()
    expect(await plans.load('binding')).toBe(false)
    expect(mocks.live.activateBinding).not.toHaveBeenCalled()
    const cancelled = plans.remove('binding')
    ui.cancel()
    await cancelled
    expect(mocks.binding.savedBindings.list).toHaveLength(1)
    expect(mocks.binding.clearDraft).not.toHaveBeenCalled()
    const accepted = plans.remove('binding')
    ui.accept()
    await accepted
    expect(mocks.binding.savedBindings.list).toHaveLength(0)
    expect(mocks.binding.writeState).toHaveBeenCalledOnce()
    expect(mocks.binding.clearDraft).toHaveBeenCalledOnce()
    expect(mocks.active).toEqual({ activeBinding: null, activeBindingStation: null })
  })

  it('keeps unsaved content on cancel and reloads by ID after list order changes', async () => {
    const plans = useLoadFlowPlanPresenter()
    const cancelled = plans.load('target')
    expect(mocks.flow.loadPlan).not.toHaveBeenCalled()
    ui.cancel()
    expect(await cancelled).toBe(false)
    expect(mocks.flow.groups).toEqual([{ id: 'working-group' }])
    const accepted = plans.load('target')
    mocks.flow.savedPlans.list.reverse()
    ui.accept()
    expect(await accepted).toBe(true)
    expect(mocks.flow.loadPlan).toHaveBeenCalledWith(0)
  })

  it('does not delete until confirmed and never deletes a different item if the target disappears', async () => {
    const plans = useLoadFlowPlanPresenter()
    const cancelled = plans.remove('target')
    ui.cancel()
    await cancelled
    expect(mocks.flow.deletePlan).not.toHaveBeenCalled()
    const removedElsewhere = plans.remove('target')
    mocks.flow.savedPlans.list.splice(1, 1)
    ui.accept()
    await removedElsewhere
    expect(mocks.flow.deletePlan).not.toHaveBeenCalled()
    const confirmed = plans.remove('first')
    ui.accept()
    await confirmed
    expect(mocks.flow.deletePlan).toHaveBeenCalledWith(0)
  })
})
