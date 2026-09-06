<script setup lang="ts">
import type { StepField } from '~/utils/plans/stepRegistry'
import { usePlanDocumentInjected } from '~/composables/usePlanDocument'

const props = defineProps<{ field: StepField, params: Record<string, unknown>, paramsPath?: string, fieldError?: string }>()
const model = defineModel<unknown>({ required: true })
const doc = usePlanDocumentInjected()

const schemaOptions = computed(() =>
  doc.schemas.map(schema => ({ label: schema.name, value: schema.name }))
)
function resolvePath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), obj)
}
/** Schema name the entity field is scoped to (sibling `schema` in the same params object).
 * `paramsPath` prefixes the lookup when params are nested (e.g. `on-error.sink.entity`). */
const entitySchema = computed(() => {
  if (props.field.source !== 'entity') return undefined
  const segments = props.field.name.split('.')
  const siblingSegments = segments.map((seg, i, arr) => (i === arr.length - 1 ? 'schema' : seg))
  const siblingPath = props.paramsPath ? `${props.paramsPath}.${siblingSegments.join('.')}` : siblingSegments.join('.')
  const value = resolvePath(props.params, siblingPath)
  return typeof value === 'string' ? value : undefined
})
const entityOptions = computed(() => {
  if (!entitySchema.value) return []
  return (doc.schemas.find(schema => schema.name === entitySchema.value)?.entities ?? []).map(entity => ({
    label: entity,
    value: entity
  }))
})
const options = computed(() => {
  if (props.field.options) return props.field.options.map(o => o.label ?? o.value)
  if (props.field.source === 'schema') return schemaOptions.value.map(o => o.value)
  if (props.field.source === 'entity') return entityOptions.value.map(o => o.value)
  return []
})
const currentValue = computed(() => {
  const value = model.value
  return value === undefined || value === null ? '' : String(value)
})

/** Permissive input mask for `expression: true` number fields — allows partial numeric
 * or `${{ }}` typing but blocks anything else at the keystroke level. */
function numberInputIsValid(val: string) {
  return /^(-?\d*\.?\d*|\$|\$\{|\$\{\{|\$\{\{.*|\$\{\{.*\}|\$\{\{.*\}\}.*)$/.test(val)
}
function onNumberInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value
  if (numberText.value !== raw && !numberInputIsValid(raw)) {
    ; (event.target as HTMLInputElement).value = numberText.value
    return
  }
  numberText.value = raw
  if (raw === '') {
    model.value = undefined
    return
  }
  if (raw.includes('${{') || raw.includes('}}')) {
    model.value = raw
    return
  }
  let num = Number(raw)
  if (!Number.isNaN(num)) {
    if (props.field.min !== undefined && num < props.field.min) num = props.field.min
    if (props.field.max !== undefined && num > props.field.max) num = props.field.max
    model.value = num
  }
}
/** Display buffer for `expression: true` number fields */
const numberText = ref('')
watch(() => model.value, (value) => {
  if (!props.field.expression) return
  const next = value === undefined || value === null ? '' : String(value)
  if (next !== numberText.value) numberText.value = next
}, { immediate: true })

/** Live text of the autocomplete input (model only syncs on select, not per keystroke) */
const searchTerm = ref('')

const mapRows = ref<Array<{ k: string, v: string }>>([])
let lastEmitted: string | undefined
watch(
  () => [props.field.name, JSON.stringify(model.value ?? {})],
  ([, value]) => {
    if (value === lastEmitted) return
    const obj = (model.value && typeof model.value === 'object' ? model.value : {}) as Record<string, unknown>
    mapRows.value = Object.entries(obj).map(([k, v]) => ({ k, v: String(v ?? '') }))
  },
  { immediate: true }
)
function addRow() {
  mapRows.value.push({ k: '', v: props.field.mapOptions?.[0]?.value ?? '' })
}
function removeRow(index: number) {
  mapRows.value.splice(index, 1)
  commitMap()
}
function commitMap() {
  const obj: Record<string, string> = {}
  for (const row of mapRows.value) {
    if (row.k.trim()) obj[row.k.trim()] = row.v
  }
  lastEmitted = JSON.stringify(obj)
  model.value = obj
}

const isJsonField = computed(() => props.field.type === 'json')
const jsonText = ref('')
watch(
  () => model.value,
  (value) => {
    if (!isJsonField.value) return
    jsonText.value = value === undefined || value === null ? '' : JSON.stringify(value, null, 2)
  },
  { immediate: true }
)
const jsonError = ref(false)
function onJsonBlur() {
  const trimmed = jsonText.value.trim()
  if (trimmed === '') {
    model.value = undefined
    jsonError.value = false
    return
  }
  try {
    JSON.parse(trimmed)
    jsonError.value = false
    model.value = JSON.parse(trimmed)
  } catch {
    jsonError.value = true
  }
}

const hasExpression = computed(() => {
  if (props.field.type === 'json') {
    return jsonText.value.includes('${{') && jsonText.value.includes('}}')
  }
  if (props.field.type === 'select') {
    return searchTerm.value.includes('${{') && searchTerm.value.includes('}}')
  }
  const value = model.value
  if (typeof value === 'string') return value.includes('${{') && value.includes('}}')
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (k.includes('${{') && k.includes('}}')) return true
    }
    for (const v of Object.values(value)) {
      if (typeof v === 'string' && v.includes('${{') && v.includes('}}')) return true
    }
  }
  return false
})
/** Red outline for the input when this field is in a save-validation error */
const fieldErrorClass = computed(() => (props.fieldError ? 'border-error-500!' : undefined))
const expressionUi = computed(() => (hasExpression.value ? { base: 'bg-metal-primary-50' } : undefined))
const numberUi = computed(() => {
  if (!props.field.expression) return undefined
  if (numberText.value.includes('${{') && numberText.value.includes('}}')) return { base: 'bg-metal-primary-50' }
  return undefined
})
function rowHasExpression(text: string) {
  return text.includes('${{') && text.includes('}}')
}
function rowUi(text: string) {
  return rowHasExpression(text) ? { base: 'bg-metal-primary-50' } : undefined
}

/** Criteria toggle helpers */
function criteriaToggle(key: string) {
  const obj = (model.value && typeof model.value === 'object' ? model.value : {}) as Record<string, boolean>
  return Boolean(obj[key])
}
function setCriteriaToggle(key: string, value: boolean) {
  const obj = (model.value && typeof model.value === 'object' ? { ...(model.value as Record<string, boolean>) } : {}) as Record<string, boolean>
  obj[key] = value
  model.value = obj
}

/** Field-criteria list helpers */
interface FieldCriteriaEntry {
  name: string
  useDefaults: boolean
  criteria: Record<string, boolean>
}
const fieldCriteriaEntries = ref<FieldCriteriaEntry[]>([])
let lastFieldCriteriaEmit = ''
watch(
  () => model.value,
  (value) => {
    if (props.field.type !== 'field-criteria') return
    const obj = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
    const serialized = JSON.stringify(obj)
    if (serialized === lastFieldCriteriaEmit) return
    lastFieldCriteriaEmit = serialized
    fieldCriteriaEntries.value = Object.entries(obj).map(([name, val]) => ({
      name,
      useDefaults: val === null || val === undefined,
      criteria: (val && typeof val === 'object' ? val as Record<string, boolean> : {})
    }))
  },
  { immediate: true }
)
function addCriteriaField() {
  fieldCriteriaEntries.value.push({ name: '', useDefaults: true, criteria: {} })
  commitFieldCriteria()
}
function removeCriteriaField(index: number) {
  fieldCriteriaEntries.value.splice(index, 1)
  commitFieldCriteria()
}
function commitFieldCriteria() {
  const obj: Record<string, null | Record<string, boolean>> = {}
  for (const entry of fieldCriteriaEntries.value) {
    if (!entry.name.trim()) continue
    obj[entry.name.trim()] = entry.useDefaults ? null : entry.criteria
  }
  lastFieldCriteriaEmit = JSON.stringify(obj)
  model.value = obj
}
</script>

<template>
  <div v-if="field.source !== 'entity' || entitySchema">
    <label class="mb-1 flex items-center gap-1 text-xs font-medium text-gray-700 dark:text-gray-300">
      <span>{{ field.label }}</span>
      <!-- <span v-if="field.required" class="text-error-500" title="Mandatory field">*</span> -->
      <span
        v-if="field.expression && field.label"
        class="inline-flex items-center rounded bg-transparent px-1 text-[10px] text-primary-500"
        title="Supports JavaScript Expression Engine"
      >📜</span>
    </label>

    <UInputMenu v-if="field.type === 'select'" v-model:search-term="searchTerm" :model-value="currentValue"
      :items="options" mode="autocomplete" size="sm" class="w-full" :ui="expressionUi" :class="fieldErrorClass"
      :placeholder="field.expression ? 'Select or type ${{ }} expression…' : 'Select…'"
      @update:model-value="model = $event" />

    <UInputTags v-else-if="field.type === 'tags'" :model-value="(Array.isArray(model) ? model : []) as string[]"
      placeholder="Type and press Enter" size="sm" class="w-full" :ui="expressionUi" :class="fieldErrorClass"
      @update:model-value="model = $event" />

    <USwitch v-else-if="field.type === 'switch'" :model-value="Boolean(model)" @update:model-value="model = $event" />

    <UTextarea v-else-if="field.type === 'textarea'" :model-value="currentValue" :placeholder="field.placeholder"
      :rows="4" size="sm" class="w-full" :ui="expressionUi" :class="fieldErrorClass"
      @update:model-value="model = $event" />

    <UInput v-else-if="field.type === 'number'"
      :model-value="field.expression ? numberText : (model === undefined || model === null ? '' : String(model))"
      :type="field.expression ? 'text' : 'number'" :min="field.expression ? undefined : field.min"
      :max="field.expression ? undefined : field.max"
      :placeholder="field.expression ? (field.placeholder ?? 'Number or ${{ }} expression…') : field.placeholder"
      size="sm" class="w-full" :ui="numberUi" :class="fieldErrorClass" @input="onNumberInput" />

    <div v-else-if="field.type === 'map'">
      <div class="space-y-1.5">
        <div v-for="(row, index) in mapRows" :key="index" class="flex items-center gap-1.5">
          <UInput v-model="row.k" :placeholder="field.mapKey" size="sm" class="flex-1" :ui="rowUi(row.k)"
            @update:model-value="commitMap" />
          <USelect v-if="field.mapOptions" v-model="row.v" :items="field.mapOptions" size="sm" class="flex-1"
            @update:model-value="commitMap" />
          <UInput v-else v-model="row.v" :placeholder="field.mapValue" size="sm" class="flex-1" :ui="rowUi(row.v)"
            @update:model-value="commitMap" />
          <UButton icon="i-lucide-minus" size="xs" variant="ghost" color="primary" aria-label="Remove entry"
            @click="removeRow(index)" />
        </div>
        <UButton icon="i-lucide-plus" label="Add entry" size="xs" variant="soft" color="neutral" @click="addRow" />
      </div>
    </div>

    <div v-else-if="field.type === 'kv'">
      <div class="space-y-1.5">
        <div v-for="(row, index) in mapRows" :key="index" class="flex items-center gap-1.5">
          <UInput v-model="row.k" placeholder="field" size="sm" class="flex-1" :ui="rowUi(row.k)"
            @update:model-value="commitMap" />
          <USelect v-if="field.mapOptions" v-model="row.v" :items="field.mapOptions" size="sm" class="flex-1"
            @update:model-value="commitMap" />
          <UInput v-else v-model="row.v" placeholder="value" size="sm" class="flex-1" :ui="rowUi(row.v)"
            @update:model-value="commitMap" />
          <UButton icon="i-lucide-minus" size="xs" variant="ghost" color="primary" aria-label="Remove entry"
            @click="removeRow(index)" />
        </div>
        <UButton icon="i-lucide-plus" size="xs" variant="soft" color="neutral" class="text-[0.7rem]" @click="addRow"
          :label="field.kvAddLabel || 'Add entry'" />
      </div>
    </div>

    <UTextarea v-else-if="field.type === 'json'" :model-value="jsonText"
      :class="[jsonError ? 'border-error-500' : 'font-mono', fieldErrorClass]" :rows="5" size="sm" class="w-full"
      :ui="expressionUi" spellcheck="false" placeholder="{ &quot;key&quot;: &quot;value&quot; }"
      @update:model-value="jsonText = $event"
      @blur="onJsonBlur" />

    <div v-else-if="field.type === 'criteria'" class="grid grid-cols-2 gap-x-4 gap-y-2">
      <label v-for="item in field.criteriaItems" :key="item.key"
        class="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
        <USwitch :model-value="criteriaToggle(item.key)" size="xs"
          @update:model-value="setCriteriaToggle(item.key, $event)" />
        <span :title="item.hint">{{ item.label }}</span>
      </label>
    </div>

    <div v-else-if="field.type === 'field-criteria'">
      <div class="space-y-3">
        <div v-for="(entry, index) in fieldCriteriaEntries" :key="index"
          class="rounded border border-gray-100 dark:border-gray-800 p-2.5 space-y-2">
          <div class="flex items-center gap-2">
            <UInput v-model="entry.name" placeholder="Field name" size="sm" class="flex-1"
              @update:model-value="commitFieldCriteria" />
            <UButton icon="i-lucide-minus" size="xs" variant="ghost" color="primary" aria-label="Remove field"
              @click="removeCriteriaField(index)" />
          </div>
          <div class="flex items-center gap-2">
            <USwitch v-model="entry.useDefaults" size="xs"
              @update:model-value="commitFieldCriteria" />
            <span class="text-[11px] text-gray-400 dark:text-gray-500">Use defaults</span>
          </div>
          <div v-if="!entry.useDefaults" class="grid grid-cols-2 gap-x-4 gap-y-1.5 pl-4">
            <label v-for="item in field.criteriaItems" :key="item.key"
              class="flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-400 cursor-pointer">
              <USwitch :model-value="Boolean(entry.criteria[item.key])" size="xs"
                @update:model-value="entry.criteria[item.key] = $event; commitFieldCriteria()" />
              <span :title="item.hint">{{ item.label }}</span>
            </label>
          </div>
        </div>
        <UButton icon="i-lucide-plus" label="Add field" size="xs" variant="soft" color="neutral"
          @click="addCriteriaField" />
      </div>
    </div>

    <UInput v-else :model-value="currentValue" :placeholder="field.placeholder" size="sm" class="w-full"
      :ui="expressionUi" :class="fieldErrorClass" @update:model-value="model = $event" />

    <p v-if="fieldError" class="mt-1 flex items-start gap-1 text-xs text-error-500">
      <UIcon name="i-lucide-circle-alert" class="mt-px h-3 w-3 shrink-0" />
      <span>{{ fieldError }}</span>
    </p>
    <p v-else-if="jsonError" class="mt-1 text-xs text-error-500">
      Invalid JSON — changes not applied.
    </p>
    <p v-else-if="field.hint" class="mt-1 text-xs text-gray-400 dark:text-gray-500">
      {{ field.hint }}
    </p>
  </div>
</template>
