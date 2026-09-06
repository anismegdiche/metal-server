<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { NodeProps } from '@vue-flow/core'
import type { TAuxNodeData } from '~/types/plans'
import type { StepColor } from '~/utils/plans/stepRegistry'

const props = defineProps<NodeProps<TAuxNodeData>>()

const accentText: Record<StepColor, string> = {
  primary: 'text-primary-500',
  info: 'text-info-500',
  warning: 'text-warning-500',
  success: 'text-success-500',
  error: 'text-error-500',
  secondary: 'text-secondary-500',
  neutral: 'text-gray-500'
}
const accentClass = computed(() => accentText[props.data?.color ?? 'neutral'])
</script>

<template>
  <div
    class="relative flex h-25 w-40 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
    <Handle id="left" type="target" :position="Position.Left"
      class="left-0! h-2.5! w-2.5! border-2! border-white! dark:border-gray-900!" />
    <Handle id="right" type="target" :position="Position.Right"
      class="right-0! h-2.5! w-2.5! border-2! border-white! dark:border-gray-900!" />

    <div class="mt-auto">
      <div class="flex items-center gap-2 border-t border-gray-100 px-3 py-2 dark:border-gray-800">
        <UIcon name="i-lucide-book-open"
          :class="'h-3.5 w-3.5 shrink-0 text-gray-400 ' + (props.data.side == 'right' ? 'bg-red-500' : 'bg-green-500')" />
        <div class="min-w-0 flex-1">
          <p class="text-[10px] uppercase tracking-wide text-gray-400 dark:text-gray-500">
            Schema
          </p>
          <p class="truncate font-mono text-xs text-gray-700 dark:text-gray-300">
            {{ props.data?.schema || '—' }}
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2 border-t border-gray-100 px-3 py-2 dark:border-gray-800">
        <UIcon name="i-lucide-table"
          :class="'h-3.5 w-3.5 shrink-0 text-gray-400 ' + (props.data.side == 'right' ? 'bg-red-500' : 'bg-green-500')" />
        <div class="min-w-0 flex-1">
          <p class="text-[10px] uppercase tracking-wide text-gray-400 dark:text-gray-500">
            Entity
          </p>
          <p class="truncate font-mono text-xs text-gray-700 dark:text-gray-300">
            {{ props.data?.entity || '—' }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
