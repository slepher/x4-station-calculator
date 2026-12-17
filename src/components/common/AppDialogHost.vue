<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import ConfirmDialog from './ConfirmDialog.vue'
import { useAppDialogPresenter } from './presenters/useAppDialogPresenter'

const { dialog, inputValue, error, accept, cancel } = useAppDialogPresenter()
onBeforeUnmount(cancel)
</script>

<template>
  <ConfirmDialog v-if="dialog" :title="dialog.title" :message="dialog.message"
    :name="dialog.name" :confirm-label="dialog.confirmLabel" :tone="dialog.tone" :error="error"
    :input-label="dialog.kind === 'prompt' ? dialog.inputLabel : undefined"
    v-model:input-value="inputValue" @confirm="accept" @close="cancel" />
</template>
