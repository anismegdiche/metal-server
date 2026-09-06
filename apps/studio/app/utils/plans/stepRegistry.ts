/** biome-ignore-all lint/suspicious/noTemplateCurlyInString: <!+> */
export type StepCategory = 'Data I/O'
  | 'Transform'
  | 'AI'
  | 'Flow'
  | 'Context'

export type StepColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'

export type StepFieldType
  = | 'text'
  | 'number'
  | 'select'
  | 'multi-select'
  | 'tags'
  | 'switch'
  | 'textarea'
  | 'map'
  | 'kv'
  | 'json'
  | 'criteria'
  | 'field-criteria'

export type StepFieldSource = 'static' | 'schema' | 'entity'

export interface StepFieldOption {
  label: string
  value: string
}

export interface StepCriteriaOption {
  key: string
  label: string
  hint: string
}

/** Empty-value criteria for the `remove-empty-fields` step */
export const EMPTY_VALUE_CRITERIA: StepCriteriaOption[] = [
  { key: 'null', label: 'Null', hint: 'Remove null/undefined values' },
  { key: 'empty-string', label: 'Empty string', hint: 'Remove empty string ""' },
  { key: 'blank-string', label: 'Blank string', hint: 'Remove whitespace-only strings' },
  { key: 'string-null', label: 'String "null"', hint: 'Remove literal "null" string' },
  { key: 'zero', label: 'Zero', hint: 'Remove numeric 0' },
  { key: 'false', label: 'False', hint: 'Remove boolean false' },
  { key: 'empty-array', label: 'Empty array', hint: 'Remove empty arrays []' },
  { key: 'empty-object', label: 'Empty object', hint: 'Remove empty objects {}' }
]

export interface StepField {
  /** Param key; dotted paths ('from.schema') target nested objects */
  name: string
  label?: string
  type: StepFieldType
  /** Static select options */
  options?: StepFieldOption[]
  /** Value source for select fields ('schema'/'entity' pull from server config) */
  source?: StepFieldSource
  placeholder?: string
  required?: boolean
  hint?: string
  /** Field supports the `${{ }}` JavaScript Expression Engine */
  expression?: boolean
  /** Minimum value for number fields */
  min?: number
  /** Maximum value for number fields */
  max?: number
  /** For 'map' fields: labels for key/value columns */
  mapKey?: string
  mapValue?: string
  /** Options for 'map' value column */
  mapOptions?: StepFieldOption[]
  /** Rows render in a table (map) */
  rows?: boolean
  kvAddLabel?: string
  /** Label for the add button in key-value fields */
  /** Optional group header shown above this field (and siblings with the same group) */
  group?: string
  /** Criteria items for 'criteria' and 'field-criteria' field types */
  criteriaItems?: StepCriteriaOption[]
}

export interface StepMeta {
  key: string
  label?: string
  icon: string
  color: StepColor
  category: StepCategory
  defaultParams: Record<string, unknown> | string
  formFields: StepField[]
  supportsOnError?: boolean
  supportsScopeRow?: boolean
}

/** Fields for the `on-error` block (see `U__plans_plan_on_error.ts`).
 * Retry params live under `on-error.retry.*`, sink under `on-error.sink.*`.
 * Strategy / after-retries options are made scope-dependent in StepConfigPanel.
 */
export const ON_ERROR_FIELDS: StepField[] = [
  { name: 'scope', label: 'Scope', type: 'select', options: [{ label: 'Step', value: 'step' }, { label: 'Row', value: 'row' }], hint: 'Row scope requires the step to support row-level processing', group: 'Scope' },
  { name: 'strategy', label: 'Strategy', type: 'select', options: [{ label: 'Throw', value: 'throw' }, { label: 'Skip', value: 'skip' }, { label: 'Retry', value: 'retry' }, { label: 'Sink', value: 'sink' }] },
  { name: 'retry.attempts', label: 'Retry attempts', type: 'number', hint: 'Retry strategy only', group: 'Retry' },
  { name: 'retry.delay', label: 'Retry delay (ms)', type: 'number', hint: 'Retry strategy only', group: 'Retry' },
  { name: 'retry.backoff', label: 'Backoff', type: 'select', options: [{ label: 'Fixed', value: 'fixed' }, { label: 'Linear', value: 'linear' }, { label: 'Exponential', value: 'exponential' }], hint: 'Retry strategy only', group: 'Retry' },
  { name: 'retry.max-delay', label: 'Max delay (ms)', type: 'number', hint: 'Retry strategy only', group: 'Retry' },
  { name: 'retry.after-retries', label: 'After retries', type: 'select', options: [{ label: 'Throw', value: 'throw' }, { label: 'Skip', value: 'skip' }, { label: 'Sink', value: 'sink' }], hint: 'Retry strategy only', group: 'Retry' },
  { name: 'sink.schema', label: 'Sink schema', type: 'select', source: 'schema', required: true, hint: 'Sink strategy only', group: 'Sink' },
  { name: 'sink.entity', label: 'Sink entity', type: 'select', source: 'entity', required: true, hint: 'Sink strategy only', group: 'Sink' },
  { name: 'sink.include-error', label: 'Include error details', type: 'switch', hint: 'Sink strategy only', group: 'Sink' },
  { name: 'sink.error-field', label: 'Error field name', type: 'text', hint: 'Sink strategy only', group: 'Sink' }
]

const JOIN_TYPES = [
  { label: 'Left', value: 'left' },
  { label: 'Right', value: 'right' },
  { label: 'Inner', value: 'inner' },
  { label: 'Full Outer', value: 'full-outer' },
  { label: 'Cross', value: 'cross' }
]

const SORT_DIRECTIONS = [
  { label: 'Ascending', value: 'asc' },
  { label: 'Descending', value: 'desc' }
]

const DEDUPE_METHODS = [
  { label: 'Hash', value: 'hash' },
  { label: 'Exact', value: 'exact' },
  { label: 'Ignore case', value: 'ignorecase' }
]

const DEDUPE_STRATEGIES = [
  { label: 'First', value: 'first' },
  { label: 'Last', value: 'last' },
  { label: 'Lowest', value: 'lowest' },
  { label: 'Highest', value: 'highest' },
  { label: 'Custom', value: 'custom' }
]

const OPT_SCHEMA: StepField = { name: 'schema', label: 'Schema', type: 'select', hint:'Empty to use plan data', source: 'schema', expression: true, group: 'Source' }
const OPT_ENTITY: StepField = { name: 'entity', label: 'Entity', type: 'select', source: 'entity', expression: true, group: 'Source' }
const OPT_FILTER: StepField = { name: 'filter', type: 'kv', placeholder: 'field', hint: 'Add field:value conditions', expression: true, kvAddLabel: 'Add condition', group: 'Filter' }
const OPT_FILTER_EXPRESSION: StepField = { name: 'filter-expression', type: 'text', expression: true, group: 'Filter' }
const OPT_DATA: StepField = { name: 'data', type: 'kv', placeholder: 'field', hint: 'Add field:value pairs. Empty to use plan data', expression: true, kvAddLabel: 'Add data', group: 'Data' }
const OPT_SORT: StepField = { name: 'sort', type: 'kv', placeholder: 'field or type ${{ }} expression…', mapOptions: SORT_DIRECTIONS, hint: 'Add field:direction pairs', expression: true, kvAddLabel: 'Add sorting', group: 'Sort' }
const OPT_SORT_FIELDS: StepField = { name: 'fields', type: 'kv', placeholder: 'field or type ${{ }} expression…', mapOptions: SORT_DIRECTIONS, hint: 'Add field:direction pairs (direction omitted defaults to ascending)', expression: true, kvAddLabel: 'Add field', group: 'Sort' }

/** Metadata for every step command, ordered as shown in the palette */
export const STEP_REGISTRY: StepMeta[] = [
  {
    key: 'select',
    label: 'Select',
    icon: 'i-lucide-arrow-up-from-line',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      OPT_SCHEMA,
      OPT_ENTITY,
      { name: 'fields', type: 'text', placeholder: 'id, name, email or type ${{ }} expression…', hint: 'Comma separated field names', expression: true, group: 'Fields' },
      OPT_FILTER,
      OPT_FILTER_EXPRESSION,
      OPT_SORT,
      { name: 'limit', label: 'Limit', type: 'number', min: 1, hint: 'Maximum number of rows to return', expression: true, group: 'Pagination' },
      { name: 'offset', label: 'Offset', type: 'number', min: 0, hint: 'Number of rows to skip', expression: true, group: 'Pagination' },
      { name: 'cache', type: 'number', min: 0, hint: 'Cache duration in seconds', expression: true, group: 'Cache' }
    ]
  },
  {
    key: 'insert',
    label: 'Insert',
    icon: 'i-lucide-arrow-down-to-line',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      OPT_SCHEMA,
      OPT_ENTITY,
      OPT_DATA
    ]
  },
  {
    key: 'update',
    label: 'Update',
    icon: 'i-lucide-pencil',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      OPT_SCHEMA,
      OPT_ENTITY,
      OPT_FILTER,
      OPT_FILTER_EXPRESSION,
      OPT_DATA
    ]
  },
  {
    key: 'delete',
    label: 'Delete',
    icon: 'i-lucide-trash-2',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      OPT_SCHEMA,
      OPT_ENTITY,
      OPT_FILTER,
      OPT_FILTER_EXPRESSION
    ]
  },
  {
    key: 'list-entities',
    label: 'List entities',
    icon: 'i-lucide-list-tree',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      { ...OPT_SCHEMA, hint: undefined }
    ]
  },
  {
    key: 'join',
    label: 'Join',
    icon: 'i-lucide-merge',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    defaultParams: { type: 'left' },
    formFields: [
      { ...OPT_SCHEMA, group: 'Destination' },
      { ...OPT_ENTITY, group: 'Destination' },
      { name: 'type', label: 'Type', type: 'select', options: JOIN_TYPES, expression: true, group: 'Join' },
      { name: 'left-field', label: 'Source field', type: 'text', expression: true, group: 'Join' },
      { name: 'right-field', label: 'Destination field', type: 'text', expression: true, group: 'Join' }
    ]
  },
  {
    key: 'sort',
    label: 'Sort',
    icon: 'i-lucide-arrow-down-a-z',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      OPT_SORT_FIELDS
    ]
  },
  {
    key: 'pick',
    label: 'Pick',
    icon: 'i-lucide-check-square',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      { name: 'fields', group: 'Fields to keep', type: 'tags', hint: 'Add one field per entry' }
    ]
  },
  {
    key: 'omit',
    label: 'Omit',
    icon: 'i-lucide-square-slash',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      { name: 'fields', group: 'Fields to remove', type: 'tags', hint: 'Add one field per entry' }
    ]
  },
  {
    key: 'map',
    label: 'Map',
    icon: 'i-lucide-code-2',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      { name: 'script', group: 'JS Script', type: 'textarea', required: true, hint: 'JS executed per row ($row). A `return $row;` is appended automatically.' }
    ]
  },
  {
    key: 'set-var',
    label: 'Set variable',
    icon: 'i-lucide-variable',
    color: 'success',
    category: 'Context',
    defaultParams: {},
    formFields: [
      { name: '', group: 'Variables', type: 'map', mapKey: 'Name', mapValue: 'Value', hint: 'Accessible as $vars.name' }
    ]
  },
  {
    key: 'run',
    label: 'Run AI task',
    icon: 'i-lucide-sparkles',
    color: 'primary',
    category: 'AI',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      { name: 'ai', label: 'AI engine', type: 'text', expression: true },
      { name: 'task', label: 'Task', type: 'text', expression: true },
      { name: 'params', label: 'Params', type: 'json' },
      { name: 'input', label: 'Input field', type: 'text', expression: true },
      { name: 'output', label: 'Output', type: 'map', mapKey: 'Field', mapValue: 'Result property', hint: 'Field → $result property mapping' }
    ]
  },
  {
    key: 'sync',
    label: 'Sync',
    icon: 'i-lucide-repeat-2',
    color: 'info',
    category: 'Data I/O',
    supportsOnError: true,
    defaultParams: {},
    formFields: [
      { ...OPT_SCHEMA, name: 'from.schema', label: 'From schema', group: 'Source' },
      { ...OPT_ENTITY, name: 'from.entity', label: 'From entity', group: 'Source' },
      { ...OPT_SCHEMA, name: 'to.schema', label: 'To schema', group: 'Destination' },
      { ...OPT_ENTITY, name: 'to.entity', label: 'To entity', group: 'Destination' },
      { name: 'id', group: 'Identity field', type: 'text', expression: true, hint: 'Field used as unique identity for the sync' },
    ]
  },
  {
    key: 'anonymize',
    label: 'Anonymize',
    icon: 'i-lucide-eye-off',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: {},
    formFields: [
      { name: 'fields', group: 'Fields', type: 'tags', hint: 'Add one field per entry' }
    ]
  },
  {
    key: 'remove-duplicates',
    label: 'Remove duplicates',
    icon: 'i-lucide-copy-x',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    defaultParams: { method: 'hash', strategy: 'first' },
    formFields: [
      { name: 'key', group: 'Key fields', type: 'tags', hint: 'Fields used for comparison (empty = whole row)' },
      { name: 'method', group: 'Method', type: 'select', options: DEDUPE_METHODS },
      { name: 'strategy', group: 'Strategy', type: 'select', options: DEDUPE_STRATEGIES },
      { name: 'condition', group: 'Condition', type: 'text', hint: 'Field name for lowest/highest, SQL predicate for custom' }
    ]
  },
  {
    key: 'remove-empty-fields',
    label: 'Remove empty fields',
    icon: 'i-lucide-eraser',
    color: 'warning',
    category: 'Transform',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { defaults: { 'null': false, 'empty-string': false, 'blank-string': false, 'string-null': false, 'zero': false, 'false': false, 'empty-array': false, 'empty-object': false } },
    formFields: [
      { name: 'fields',  type: 'field-criteria', group: 'Fields', criteriaItems: EMPTY_VALUE_CRITERIA },
      { name: 'defaults', type: 'criteria', group: 'Defaults', criteriaItems: EMPTY_VALUE_CRITERIA }
    ]
  },
  {
    key: 'clear',
    label: 'Clear',
    icon: 'i-lucide-ban',
    color: 'warning',
    category: 'Transform',
    defaultParams: '',
    formFields: []
  },
  {
    key: 'debug',
    label: 'Debug',
    icon: 'i-lucide-bug',
    color: 'neutral',
    category: 'Flow',
    defaultParams: '',
    formFields: []
  },
  {
    key: 'break',
    label: 'Break',
    icon: 'i-lucide-circle-stop',
    color: 'neutral',
    category: 'Flow',
    defaultParams: '',
    formFields: [
      { name: '', group: 'Condition', type: 'text', placeholder: 'Empty or ${{ expression }}', hint: 'Stop execution when the expression is truthy' }
    ]
  }
]

export const STEP_REGISTRY_MAP: Record<string, StepMeta> = Object.fromEntries(STEP_REGISTRY.map(meta => [meta.key, meta]))

export const STEP_CATEGORIES: StepCategory[] = ['Data I/O', 'Transform', 'AI', 'Flow', 'Context']

export function getStepMeta(stepKey: string): StepMeta {
  return STEP_REGISTRY_MAP[stepKey] ?? {
    key: stepKey,
    label: stepKey,
    icon: 'i-lucide-help-circle',
    color: 'neutral',
    category: 'Flow',
    defaultParams: {},
    formFields: []
  }
}
