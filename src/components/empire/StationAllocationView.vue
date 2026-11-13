<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AllocationCargoOnlyItem, AllocationVolumeGroup } from '@/types/production-workbench-contract'
import CollapsibleDetailList from '../common/CollapsibleDetailList.vue'
import StationAllocationRow from './StationAllocationRow.vue'
import StationCargoOnlyRow from './StationCargoOnlyRow.vue'

const props = defineProps<{
  groups: AllocationVolumeGroup[]
  cargoOnlyItems: AllocationCargoOnlyItem[]
  hasArchiveStation?: boolean
  hideActions?: boolean
  isMineralAffected?: (wareId: string) => boolean
  showWareActions?: (wareId: string) => boolean
  isWareLocked?: (wareId: string) => boolean
  getResolvedLevel?: (wareId: string) => number
  isWareOperable?: (wareId: string) => boolean
  isPlannedWare?: (wareId: string) => boolean
  onToggleWareLock?: (wareId: string) => void
  onToggleWarePriority?: (wareId: string) => void
  resourceBufferHours?: number
  primaryProductBufferHours?: number
  secondaryProductBufferHours?: number
}>()

const { t } = useI18n()

const visibleGroups = computed(() => props.groups.filter((group) => group.items.length > 0))

function formatVolume(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(value))
}

function getGroupTitle(key: 'container' | 'solid' | 'liquid'): string {
  if (key === 'container') return t('wareflow.container_group')
  if (key === 'solid') return t('wareflow.solid_group')
  return t('wareflow.liquid_group')
}
</script>

<template>
  <div class="allocation-view">
    <section v-for="group in visibleGroups" :key="group.key" class="allocation-group" data-testid="wareflow-group">
      <CollapsibleDetailList :is-expandable="false">
        <template #title>
          <h4 class="allocation-group-title" data-testid="wareflow-group-title">{{ getGroupTitle(group.key) }}</h4>
        </template>
        <template #header>
          <div class="allocation-group-summary">
            <template v-if="group.hasArchiveStation">
              <span>{{ t('wareflow.allocation_cur') }} {{ formatVolume(group.currentTotalVolume) }} m3</span>
              <span>{{ t('wareflow.allocation_tar') }} {{ formatVolume(group.targetTotalVolume) }} m3</span>
              <span>{{ t('wareflow.allocation_rec') }} {{ formatVolume(group.recommendedTotalVolume) }} m3</span>
            </template>
            <template v-else>
              <span>{{ t('wareflow.allocation_rec') }} {{ formatVolume(group.recommendedTotalVolume) }} m3</span>
            </template>
          </div>
          <div v-if="!hideActions" class="group-header-spacer"></div>
        </template>
      </CollapsibleDetailList>

      <StationAllocationRow
        v-for="item in group.items"
        :key="item.wareId"
        :ware-id="item.wareId"
        :mineral-affected="props.isMineralAffected?.(item.wareId)"
        :show-actions="props.showWareActions?.(item.wareId)"
        :name="item.name"
        :current-count="item.currentCount"
        :target-count="item.targetCount"
        :recommended-count="item.recommendedCount"
        :scale-max-count="item.scaleMaxCount"
        :detail-sections="item.detailSections"
        :has-archive-station="item.hasArchiveStation"
        :hide-actions="props.hideActions"
        :locked="props.isWareLocked?.(item.wareId) ?? false"
        :priority-level="props.getResolvedLevel?.(item.wareId) ?? 0"
        :non-operable="!(props.isWareOperable?.(item.wareId) ?? true)"
        :is-planned="props.isPlannedWare?.(item.wareId) ?? false"
        :resource-buffer-hours="props.resourceBufferHours ?? 1"
        :primary-product-buffer-hours="props.primaryProductBufferHours ?? 12"
        :secondary-product-buffer-hours="props.secondaryProductBufferHours ?? 2"
        :on-toggle-ware-lock="props.onToggleWareLock"
        :on-toggle-ware-priority="props.onToggleWarePriority"
      />
    </section>

    <section v-if="cargoOnlyItems.length > 0" class="allocation-group cargo-only-group" data-testid="wareflow-group">
      <CollapsibleDetailList :is-expandable="false">
        <template #title>
          <h4 class="allocation-group-title" data-testid="wareflow-group-title">{{ t('wareflow.cargo_only_group') }}</h4>
        </template>
        <template #header>
          <div v-if="!hideActions" class="group-header-spacer"></div>
        </template>
      </CollapsibleDetailList>

      <StationCargoOnlyRow
        v-for="item in cargoOnlyItems"
        :key="item.wareId"
        :name="item.name"
        :current-count="item.currentCount"
        :target-count="item.targetCount"
        :hide-actions="props.hideActions"
      />
    </section>
  </div>
</template>

<style scoped>
.allocation-view {
  @apply space-y-1;
}

.allocation-group {
  @apply mb-1;
}

.allocation-group-title {
  @apply text-sm font-bold text-slate-300;
}

.allocation-group-summary {
  @apply flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400;
}
.allocation-group-summary > span { @apply whitespace-nowrap; }

.allocation-group > :deep(.item-container > .main-row) { @apply h-auto min-h-8 gap-3; }
.allocation-group > :deep(.item-container > .main-row > .label-group) { @apply shrink-0; }
.allocation-group > :deep(.item-container > .main-row > .right-group) { @apply min-w-0; }

.group-header-spacer {
  @apply w-20 flex-none;
}
</style>
