<script setup lang="ts">
import type { TreeItem } from '@nuxt/ui'
import { getProviderIcon } from '~/utils/constants'

interface SourceConfig {
  provider: string
  database?: string
  host?: string
  port?: number
  user?: string
  password?: string
  options?: Record<string, any>
}

interface SchemaConfig {
  source?: string
  entities?: Record<string, { source: string; entity: string }>
}

const props = defineProps<{
  sources: Record<string, SourceConfig>
  schemas: Record<string, SchemaConfig>
}>()

const expandedKeys = ref<string[]>([])
const selectedKey = ref<string | null>(null)
const previewRows = ref<Record<string, unknown>[]>([])
const previewFields = ref<string[]>([])
const previewTotal = ref<number | null>(null)
const previewLoading = ref(false)
const previewError = ref<string | null>(null)

const PREVIEW_LIMIT = 50

const sourceEntities = ref<Record<string, { name: string; type?: string; size?: number }[]>>({})
const sourceEntitiesLoading = ref<Record<string, boolean>>({})
const sourceEntitiesError = ref<Record<string, string>>({})

async function fetchSourceEntities(sourceName: string) {
  if (sourceEntitiesLoading.value[sourceName]) return
  sourceEntitiesLoading.value[sourceName] = true
  sourceEntitiesError.value[sourceName] = ''
  try {
    const res = await $fetch<Record<string, unknown>>(`/server-api/api/source/${encodeURIComponent(sourceName)}`)
    const rows = (res.rows ?? []) as Record<string, unknown>[]
    sourceEntities.value[sourceName] = rows.map((r: Record<string, unknown>) => ({
      name: String(r.name ?? ''),
      type: r.type ? String(r.type) : undefined,
      size: r.size ? Number(r.size) : undefined,
    }))
  } catch (e: any) {
    const data = e?.data ?? e?.response?._data
    sourceEntitiesError.value[sourceName] = data?.error ?? data?.message ?? e?.message ?? 'Unknown error'
    sourceEntities.value[sourceName] = []
  } finally {
    sourceEntitiesLoading.value[sourceName] = false
  }
}

async function fetchEntityRows(sourceName: string, entityName: string) {
  previewLoading.value = true
  previewRows.value = []
  previewFields.value = []
  previewTotal.value = null
  previewError.value = null
  try {
    const res = await $fetch<Record<string, unknown>>(
      `/server-api/api/source/${encodeURIComponent(sourceName)}/${encodeURIComponent(entityName)}?limit=${PREVIEW_LIMIT}`,
    )
    const rows = (res.rows ?? []) as Record<string, unknown>[]
    let fieldNames: string[] = []
    const fieldsObj = res.fields
    if (fieldsObj && typeof fieldsObj === 'object' && !Array.isArray(fieldsObj)) {
      fieldNames = Object.keys(fieldsObj)
    }
    if (fieldNames.length === 0 && rows.length > 0) {
      fieldNames = Object.keys(rows[0]!)
    }
    const metadata = res.metadata as { __pagination__?: { total?: number } } | undefined
    previewTotal.value = metadata?.__pagination__?.total ?? null
    previewFields.value = fieldNames
    previewRows.value = rows
  } catch (e: any) {
    const data = e?.data ?? e?.response?._data
    previewError.value = data?.error ?? data?.message ?? e?.message ?? 'Unknown error'
    previewFields.value = []
    previewRows.value = []
    previewTotal.value = null
  } finally {
    previewLoading.value = false
  }
}

const selectedEntity = computed(() => {
  if (!selectedKey.value) return null
  const parts = selectedKey.value.split('/')
  if (parts.length !== 2) return null
  return { source: parts[0]!, entity: parts[1]! }
})

const treeItems = computed<TreeItem[]>(() => {
  return Object.entries(props.sources).map(([name, config]) => {
    const isLoading = sourceEntitiesLoading.value[name] ?? false
    const entities = sourceEntities.value[name]

    let children: TreeItem[]
    if (isLoading) {
      children = [{ label: 'Loading…', disabled: true }]
    } else if (sourceEntitiesError.value[name]) {
      children = [{ label: sourceEntitiesError.value[name], disabled: true, icon: 'i-lucide-circle-alert', _isError: true }]
    } else if (entities !== undefined) {
      children = entities.map(e => ({
        label: e.name,
        icon: 'i-lucide-table',
        _size: e.size,
      }))
      if (children.length === 0) {
        children = [{ label: 'No entities', disabled: true }]
      }
    } else {
      children = [{ label: '…', disabled: true }]
    }

    return {
      label: name,
      icon: getProviderIcon(config.provider),
      onSelect: (e: Event) => e.preventDefault(),
      _isSource: true,
      children,
    }
  })
})

function getTreeItemKey(item: TreeItem): string {
  const label = item.label ?? ''
  if (item.onSelect) return label
  const parentEntry = treeItems.value.find(parent =>
    parent.children?.some(child => child === item),
  )
  if (parentEntry?.label) return `${parentEntry.label}/${label}`
  return label
}

function onTreeToggle(_event: unknown, item: TreeItem) {
  const key = getTreeItemKey(item)
  if (key.includes('/')) return
  const alreadyLoaded = sourceEntities.value[key] !== undefined && !sourceEntitiesError.value[key]
  if (!alreadyLoaded && !sourceEntitiesLoading.value[key]) {
    fetchSourceEntities(key)
  }
}

function onTreeSelect(_event: unknown, item: TreeItem) {
  const key = getTreeItemKey(item)
  if (!key.includes('/')) return
  selectedKey.value = key
  const parts = key.split('/')
  fetchEntityRows(parts[0]!, parts[1]!)
}
</script>

<template>
  <UCard class="bg-metal-gradient">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-table" class="size-5 text-info" />
        <h2 class="font-semibold text-sm">Source Browser</h2>
      </div>
    </template>

    <div class="flex h-96">
      <div class="w-56 border-r border-default flex flex-col shrink-0">
        <div class="flex-1 overflow-auto p-2">
          <UTree
            :items="treeItems"
            :get-key="getTreeItemKey"
            v-model:expanded="expandedKeys"
            size="sm"
            @toggle="onTreeToggle"
            @select="onTreeSelect"
          >
            <template #item-leading="{ item }">
              <UIcon
                v-if="item.icon"
                :name="item.icon"
                :class="(item as any)._isError ? 'text-error' : (item as any)._isSource ? 'text-primary' : 'text-info'"
                class="size-4 shrink-0"
              />
            </template>
            <template #item-label="{ item }">
              <UTooltip v-if="(item as any)._isError" :text="String(item.label)" :ui="{ content: 'max-w-full text-xs h-full' }">
                <span class="text-error">{{ item.label }}</span>
              </UTooltip>
              <span v-else>{{ item.label }}</span>
            </template>
            <template #item-trailing="{ item }">
              <span v-if="(item as any)._size" class="text-[10px] text-muted">
                {{ (item as any)._size.toLocaleString() }}
              </span>
            </template>
          </UTree>
          <div v-if="treeItems.length === 0" class="px-2 py-1 text-xs text-muted italic">No sources</div>
        </div>
      </div>

      <div class="flex-1 flex flex-col min-w-0">
        <div v-if="selectedEntity" class="flex flex-col h-full">
          <div class="px-3 py-2 border-b border-default flex items-center justify-between">
            <div>
              <h3 class="text-sm font-medium">{{ selectedEntity.source }}.{{ selectedEntity.entity }}</h3>
              <p class="text-[10px] text-muted">
                <template v-if="previewTotal != null && previewRows.length < previewTotal">Showing first {{
                  previewRows.length }} of {{ previewTotal.toLocaleString() }} rows</template>
                <template v-else>{{ previewRows.length }} rows</template>
                &middot; {{ previewFields.length }} columns
              </p>
            </div>
            <div class="flex gap-1 flex-wrap">
              <UBadge v-for="col in previewFields" :key="col" variant="subtle" color="neutral" size="sm">
                {{ col }}
              </UBadge>
            </div>
          </div>
          <div class="flex-1 overflow-auto p-3">
            <div v-if="previewLoading" class="flex items-center justify-center text-muted text-sm py-8">Loading rows...
            </div>
            <UTable v-else-if="previewRows.length > 0"
              :columns="previewFields.map(c => ({ accessorKey: c, header: c }))" :data="previewRows"
              :ui="{ th: 'px-2', td: 'px-2 py-1 text-xs' }" />
            <div v-else-if="previewError" class="flex flex-col items-center justify-center text-sm py-8 gap-2">
              <UIcon name="i-lucide-circle-alert" class="size-8 text-error" />
              <span class="text-error font-medium">Failed to load data</span>
              <span class="text-xs text-muted text-center max-w-sm">{{ previewError }}</span>
            </div>
            <div v-else class="flex items-center justify-center text-muted text-sm py-8">No rows returned</div>
          </div>
        </div>
        <div v-else class="flex-1 flex items-center justify-center text-muted text-sm">
          Select an entity from the explorer
        </div>
      </div>
    </div>
  </UCard>
</template>
