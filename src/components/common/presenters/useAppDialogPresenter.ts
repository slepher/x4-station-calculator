import { ref, shallowRef } from 'vue'

interface DialogOptions {
  title: string
  message: string
  name?: string
  confirmLabel: string
  tone?: 'danger' | 'primary'
}

interface PromptOptions extends DialogOptions {
  initialValue: string
  inputLabel: string
  emptyError: string
}

type Dialog = (DialogOptions & { kind: 'confirm' }) | (PromptOptions & { kind: 'prompt' })
const dialog = shallowRef<Dialog | null>(null)
const inputValue = ref('')
const error = ref('')
let resolveDialog: ((value: boolean | string | null) => void) | null = null

export function useAppDialogPresenter() {
  function requestConfirmation(options: DialogOptions): Promise<boolean> {
    // One modal owns focus; repeated clicks must not queue destructive actions.
    if (dialog.value !== null) return Promise.resolve(false)
    error.value = ''
    return new Promise(resolve => {
      resolveDialog = value => resolve(value === true)
      dialog.value = { ...options, kind: 'confirm' }
    })
  }

  function requestText(options: PromptOptions): Promise<string | null> {
    if (dialog.value !== null) return Promise.resolve(null)
    inputValue.value = options.initialValue
    error.value = ''
    return new Promise(resolve => {
      resolveDialog = value => resolve(typeof value === 'string' ? value : null)
      dialog.value = { ...options, kind: 'prompt' }
    })
  }

  function finish(value: boolean | string | null) {
    const resolve = resolveDialog
    resolveDialog = null
    dialog.value = null
    error.value = ''
    resolve?.(value)
  }

  function accept() {
    if (dialog.value === null) return
    if (dialog.value.kind === 'confirm') {
      finish(true)
      return
    }
    const value = inputValue.value.trim()
    if (!value) {
      error.value = dialog.value.emptyError
      return
    }
    finish(value)
  }

  return { dialog, inputValue, error, requestConfirmation, requestText, accept, cancel: () => finish(null) }
}
