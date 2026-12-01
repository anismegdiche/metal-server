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
  /** Hide from the palette (kept in the registry for loading/serialization fallback) */
  hidden?: boolean
  /** Fixed `ai` engine value for AI run presets (serialized under the `run` step key) */
  ai?: string
  /** Fixed `task` value for AI run presets (serialized under the `run` step key) */
  task?: string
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

const OPT_SCHEMA: StepField = { name: 'schema', label: 'Schema', type: 'select', hint: 'Empty to use plan data', source: 'schema', expression: true, group: 'Source' }
const OPT_ENTITY: StepField = { name: 'entity', label: 'Entity', type: 'select', source: 'entity', expression: true, group: 'Source' }
const OPT_FILTER: StepField = { name: 'filter', type: 'kv', placeholder: 'field', hint: 'Add field:value conditions', expression: true, kvAddLabel: 'Add condition', group: 'Filter' }
const OPT_FILTER_EXPRESSION: StepField = { name: 'filter-expression', type: 'text', expression: true, group: 'Filter' }
const OPT_DATA: StepField = { name: 'data', type: 'kv', placeholder: 'field', hint: 'Add field:value pairs. Empty to use plan data', expression: true, kvAddLabel: 'Add data', group: 'Data' }
const OPT_SORT: StepField = { name: 'sort', type: 'kv', placeholder: 'field or type ${{ }} expression…', mapOptions: SORT_DIRECTIONS, hint: 'Add field:direction pairs', expression: true, kvAddLabel: 'Add sorting', group: 'Sort' }
const OPT_SORT_FIELDS: StepField = { name: 'fields', type: 'kv', placeholder: 'field or type ${{ }} expression…', mapOptions: SORT_DIRECTIONS, hint: 'Add field:direction pairs (direction omitted defaults to ascending)', expression: true, kvAddLabel: 'Add field', group: 'Sort' }

/** Language codes supported by the OCR engine (`OCR_LANG_ISO` on the server) */
const OCR_LANGS: StepFieldOption[] = [
  { label: 'Arabic', value: 'ar_AR' },
  { label: 'Chinese (Simplified)', value: 'zh_CN' },
  { label: 'Chinese (Traditional)', value: 'zh_TW' },
  { label: 'German', value: 'de_DE' },
  { label: 'English', value: 'en_EN' },
  { label: 'French', value: 'fr_FR' },
  { label: 'Italian', value: 'it_IT' },
  { label: 'Japanese', value: 'ja_JP' },
  { label: 'Korean', value: 'ko_KR' },
  { label: 'Portuguese', value: 'pt_PT' },
  { label: 'Russian', value: 'ru_RU' },
  { label: 'Spanish', value: 'es_ES' }
]

/** Language codes selectable for the `translation` task source/target */
const TRANSLATION_LANGS: StepFieldOption[] = [
  { label: 'Arabic', value: 'ar_AR' },
  { label: 'Bulgarian', value: 'bg_BG' },
  { label: 'Chinese (Simplified)', value: 'zh_CN' },
  { label: 'Chinese (Traditional)', value: 'zh_TW' },
  { label: 'German', value: 'de_DE' },
  { label: 'English', value: 'en_EN' },
  { label: 'French', value: 'fr_FR' },
  { label: 'Japanese', value: 'ja_JP' },
  { label: 'Korean', value: 'ko_KR' },
  { label: 'Portuguese', value: 'pt_PT' },
  { label: 'Russian', value: 'ru_RU' },
  { label: 'Spanish', value: 'es_ES' }
]

/** Common `run` step fields shared by every AI task preset */
const RUN_INPUT: StepField = { name: 'input', group: 'Input', type: 'text', expression: true, hint: 'Source field' }
const RUN_OUTPUT: StepField = { name: 'output', group: 'Output', type: 'map', mapKey: 'Field', mapValue: 'Result property', expression: true, hint: 'Field → result property mapping' }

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
    key: 'run-ocr-image-to-string',
    label: 'OCR · Image to string',
    icon: 'i-lucide-scan-text',
    color: 'primary',
    category: 'AI',
    ai: 'ocr',
    task: 'image-to-string',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { lang: 'en_EN' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.lang', group: 'Language', type: 'select', options: OCR_LANGS, expression: true, hint: 'Language used for OCR extraction' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-emotion-detection',
    label: 'Text · Emotion detection',
    icon: 'i-lucide-smile',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'emotion-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { top: 7 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.top', label: 'Top emotions', type: 'number', min: 1, max: 7, expression: true, hint: 'Number of top emotions to return', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-fill-mask',
    label: 'Text · Fill mask',
    icon: 'i-lucide-ellipsis',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'fill-mask',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-keyword-extraction',
    label: 'Text · Keyword extraction',
    icon: 'i-lucide-tag',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'keyword-extraction',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-language-detection',
    label: 'Text · Language detection',
    icon: 'i-lucide-globe',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'language-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-paraphrase-detection',
    label: 'Text · Paraphrase detection',
    icon: 'i-lucide-quote',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'paraphrase-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { target: '' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.target', label: 'Target text', type: 'text', expression: true, hint: 'Text to compare against the input', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-question-answering',
    label: 'Text · Question answering',
    icon: 'i-lucide-help-circle',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'question-answering',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { question: '' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.question', label: 'Question', type: 'text', expression: true, hint: 'Question to answer from the input context', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-sentence-similarity',
    label: 'Text · Sentence similarity',
    icon: 'i-lucide-scale',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'sentence-similarity',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { sentences: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.sentences', label: 'Sentences', type: 'tags', expression: true, hint: 'Sentences to compare against the input', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-sentiment-analysis',
    label: 'Text · Sentiment analysis',
    icon: 'i-lucide-smile-plus',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'sentiment-analysis',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { top: 3 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.top', label: 'Top labels', type: 'number', min: 1, expression: true, hint: 'Number of top sentiment labels to return', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-summarization',
    label: 'Text · Summarization',
    icon: 'i-lucide-align-left',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'summarization',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { 'min-length': 10, 'max-length': 20 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.min-length', label: 'Min length', type: 'number', min: 1, expression: true, group: 'Text' },
      { name: 'params.max-length', label: 'Max length', type: 'number', min: 1, expression: true, group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-text-generation',
    label: 'Text · Text generation',
    icon: 'i-lucide-wand-sparkles',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'text-generation',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { 'max-length': 50, 'do-sample': true, 'temperature': 0.9 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.max-length', label: 'Max length', type: 'number', min: 1, expression: true, hint: 'Maximum length in tokens', group: 'Text' },
      { name: 'params.do-sample', label: 'Do sample', type: 'switch', expression: true, hint: 'Sampling (true) or greedy decoding (false)', group: 'Text' },
      { name: 'params.temperature', label: 'Temperature', type: 'number', min: 0.01, max: 2, expression: true, hint: 'Randomness (low = focused, high = creative)', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-ner',
    label: 'Text · Named entity recognition',
    icon: 'i-lucide-person-standing',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'ner',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { grouped: true } },
    formFields: [
      RUN_INPUT,
      { name: 'params.grouped', label: 'Grouped', type: 'switch', expression: true, hint: 'Group entities of the same token', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-toxicity-detection',
    label: 'Text · Toxicity detection',
    icon: 'i-lucide-biohazard',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'toxicity-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { top: 3 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.top', label: 'Top labels', type: 'number', min: 1, expression: true, hint: 'Number of top toxicity predictions to return', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-translation',
    label: 'Text · Translation',
    icon: 'i-lucide-languages',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'translation',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { source: 'en_EN', target: 'fr_FR' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.source', label: 'Source language', type: 'select', options: TRANSLATION_LANGS, expression: true, group: 'Text' },
      { name: 'params.target', label: 'Target language', type: 'select', options: TRANSLATION_LANGS, expression: true, group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-zero-shot-classification',
    label: 'Text · Zero-shot classification',
    icon: 'i-lucide-list-filter',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'zero-shot-classification',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { labels: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'Labels', type: 'tags', expression: true, hint: 'Possible class labels', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-image-classification',
    label: 'Image · Classification',
    icon: 'i-lucide-image',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'image-classification',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-image-segmentation',
    label: 'Image · Segmentation',
    icon: 'i-lucide-shapes',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'image-segmentation',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-image-to-text',
    label: 'Image · Image to text',
    icon: 'i-lucide-file-text',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'image-to-text',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-object-detection',
    label: 'Image · Object detection',
    icon: 'i-lucide-scan-search',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'object-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-visual-question-answering',
    label: 'Image · Visual question answering',
    icon: 'i-lucide-eye',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'visual-question-answering',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { question: '' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.question', label: 'Question', type: 'text', expression: true, hint: 'Question about the image', group: 'Image' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-audio-audio-classification',
    label: 'Audio · Classification',
    icon: 'i-lucide-music',
    color: 'warning',
    category: 'AI',
    ai: 'audio',
    task: 'audio-classification',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-audio-automatic-speech-recognition',
    label: 'Audio · Speech recognition',
    icon: 'i-lucide-mic',
    color: 'warning',
    category: 'AI',
    ai: 'audio',
    task: 'automatic-speech-recognition',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      RUN_OUTPUT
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
    hidden: true,
    defaultParams: {},
    formFields: [
      { name: 'ai', label: 'AI engine', type: 'text', expression: true },
      { name: 'task', label: 'Task', type: 'text', expression: true },
      { name: 'params', label: 'Params', type: 'json' },
      RUN_INPUT,
      RUN_OUTPUT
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
    icon: 'i-lucide-venetian-mask',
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
      { name: 'fields', type: 'field-criteria', group: 'Fields', criteriaItems: EMPTY_VALUE_CRITERIA },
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

/** Resolve the display palette key for a `run` step's `ai`/`task` pair.
 * Returns undefined when the pair has no preset (falls back to the generic `run` step). */
export function aiTaskToStepKey(ai: unknown, task: unknown): string | undefined {
  if (typeof ai !== 'string' || typeof task !== 'string') return undefined
  const preset = STEP_REGISTRY.find(meta => meta.ai === ai && meta.task === task)
  return preset?.key
}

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
