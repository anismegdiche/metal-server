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

const VALUE_TYPES = [
  { label: 'Date', value: 'date' },
  { label: 'Amount', value: 'amount' },
  { label: 'Number', value: 'number' },
  { label: 'Quantity', value: 'quantity' }
]

const DATE_ORDERS = [
  { label: 'Day / Month / Year', value: 'DMY' },
  { label: 'Month / Day / Year', value: 'MDY' },
  { label: 'Year / Month / Day', value: 'YMD' }
]

const ANONYMIZATION_METHODS = [
  { label: 'Blur', value: 'blur' },
  { label: 'Pixelate', value: 'pixelate' },
  { label: 'Fill', value: 'fill' }
]

const IMAGE_FORMATS = [
  { label: 'JPEG', value: 'jpeg' },
  { label: 'PNG', value: 'png' }
]

const DOCUMENT_FORMATS = [
  { label: 'Markdown', value: 'markdown' },
  { label: 'Text', value: 'text' },
  { label: 'HTML', value: 'html' },
  { label: 'JSON', value: 'json' }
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

/** Language codes accepted by the `keyword-extraction` task (`TEXT_KEYWORD_EXTRACTION_ISO` = `TEXT_LANGUAGE_DETECTION_ISO` on the server) */
const KEYWORD_EXTRACTION_LANGS: StepFieldOption[] = [
  { label: 'Afrikaans', value: 'af_ZA' },
  { label: 'Albanian', value: 'sq_AL' },
  { label: 'Alemannic', value: 'als_XX' },
  { label: 'Amharic', value: 'am_ET' },
  { label: 'Arabic', value: 'ar_AR' },
  { label: 'Aragonese', value: 'an_ES' },
  { label: 'Armenian', value: 'hy_AM' },
  { label: 'Assamese', value: 'as_IN' },
  { label: 'Asturian', value: 'ast_ES' },
  { label: 'Avaric', value: 'av_RU' },
  { label: 'Azerbaijani', value: 'az_AZ' },
  { label: 'Bangla', value: 'bn_IN' },
  { label: 'Bashkir', value: 'ba_RU' },
  { label: 'Basque', value: 'eu_ES' },
  { label: 'Bavarian', value: 'bar_DE' },
  { label: 'Belarusian', value: 'be_BY' },
  { label: 'Bhojpuri', value: 'bh_IN' },
  { label: 'Bikol', value: 'bcl_PH' },
  { label: 'Bishnupriya', value: 'bpy_IN' },
  { label: 'Bosnian', value: 'bs_BA' },
  { label: 'Breton', value: 'br_FR' },
  { label: 'Bulgarian', value: 'bg_BG' },
  { label: 'Buriat', value: 'bxr_RU' },
  { label: 'Burmese', value: 'my_MM' },
  { label: 'Cantonese', value: 'yue_HK' },
  { label: 'Catalan', value: 'ca_ES' },
  { label: 'Cebuano', value: 'ceb_PH' },
  { label: 'Central Kurdish', value: 'ckb_IQ' },
  { label: 'Chavacano', value: 'cbk_PH' },
  { label: 'Chechen', value: 'ce_RU' },
  { label: 'Chinese', value: 'zh_CN' },
  { label: 'Chuvash', value: 'cv_RU' },
  { label: 'Cornish', value: 'kw_GB' },
  { label: 'Corsican', value: 'co_FR' },
  { label: 'Croatian', value: 'hr_HR' },
  { label: 'Czech', value: 'cs_CZ' },
  { label: 'Danish', value: 'da_DK' },
  { label: 'Divehi', value: 'dv_MV' },
  { label: 'Doteli', value: 'dty_NP' },
  { label: 'Dutch', value: 'nl_NL' },
  { label: 'Egyptian Arabic', value: 'arz_EG' },
  { label: 'Emilian-Romagnol', value: 'eml_IT' },
  { label: 'English', value: 'en_EN' },
  { label: 'Erzya', value: 'myv_RU' },
  { label: 'Esperanto', value: 'eo_XX' },
  { label: 'Estonian', value: 'et_EE' },
  { label: 'Fiji Hindi', value: 'hif_FJ' },
  { label: 'Filipino', value: 'tl_XX' },
  { label: 'Finnish', value: 'fi_FI' },
  { label: 'French', value: 'fr_FR' },
  { label: 'Galician', value: 'gl_ES' },
  { label: 'Georgian', value: 'ka_GE' },
  { label: 'German', value: 'de_DE' },
  { label: 'Greek', value: 'el_GR' },
  { label: 'Guarani', value: 'gn_PY' },
  { label: 'Gujarati', value: 'gu_IN' },
  { label: 'Haitian Creole', value: 'ht_HT' },
  { label: 'Hebrew', value: 'he_IL' },
  { label: 'Hindi', value: 'hi_IN' },
  { label: 'Hungarian', value: 'hu_HU' },
  { label: 'Icelandic', value: 'is_IS' },
  { label: 'Ido', value: 'io_XX' },
  { label: 'Iloko', value: 'ilo_PH' },
  { label: 'Indonesian', value: 'id_ID' },
  { label: 'Interlingua', value: 'ia_XX' },
  { label: 'Interlingue', value: 'ie_XX' },
  { label: 'Irish', value: 'ga_IE' },
  { label: 'Italian', value: 'it_IT' },
  { label: 'Japanese', value: 'ja_JP' },
  { label: 'Javanese', value: 'jv_ID' },
  { label: 'Kalmyk', value: 'xal_RU' },
  { label: 'Kannada', value: 'kn_IN' },
  { label: 'Karachay-Balkar', value: 'krc_RU' },
  { label: 'Kazakh', value: 'kk_KZ' },
  { label: 'Khmer', value: 'km_KH' },
  { label: 'Komi', value: 'kv_RU' },
  { label: 'Konkani', value: 'gom_IN' },
  { label: 'Korean', value: 'ko_KR' },
  { label: 'Kurdish', value: 'ku_TR' },
  { label: 'Kyrgyz', value: 'ky_KG' },
  { label: 'Lao', value: 'lo_LA' },
  { label: 'Latin', value: 'la_VA' },
  { label: 'Latvian', value: 'lv_LV' },
  { label: 'Lezghian', value: 'lez_RU' },
  { label: 'Limburgish', value: 'li_NL' },
  { label: 'Lithuanian', value: 'lt_LT' },
  { label: 'Lojban', value: 'jbo_XX' },
  { label: 'Lombard', value: 'lmo_IT' },
  { label: 'Low German', value: 'nds_DE' },
  { label: 'Lower Sorbian', value: 'dsb_DE' },
  { label: 'Luxembourgish', value: 'lb_LU' },
  { label: 'Macedonian', value: 'mk_MK' },
  { label: 'Maithili', value: 'mai_IN' },
  { label: 'Malagasy', value: 'mg_MG' },
  { label: 'Malay', value: 'ms_MY' },
  { label: 'Malayalam', value: 'ml_IN' },
  { label: 'Maltese', value: 'mt_MT' },
  { label: 'Manx', value: 'gv_IM' },
  { label: 'Marathi', value: 'mr_IN' },
  { label: 'Mari', value: 'mhr_RU' },
  { label: 'Mazanderani', value: 'mzn_IR' },
  { label: 'Minangkabau', value: 'min_ID' },
  { label: 'Mingrelian', value: 'xmf_GE' },
  { label: 'Mirandese', value: 'mwl_PT' },
  { label: 'Mongolian', value: 'mn_MN' },
  { label: 'Nahuatl', value: 'nah_MX' },
  { label: 'Neapolitan', value: 'nap_IT' },
  { label: 'Nepali', value: 'ne_NP' },
  { label: 'Newari', value: 'new_NP' },
  { label: 'Northern Frisian', value: 'frr_DE' },
  { label: 'Northern Luri', value: 'lrc_IR' },
  { label: 'Norwegian', value: 'no_NO' },
  { label: 'Norwegian Nynorsk', value: 'nn_NO' },
  { label: 'Occitan', value: 'oc_FR' },
  { label: 'Odia', value: 'or_IN' },
  { label: 'Ossetic', value: 'os_RU' },
  { label: 'Palatine German', value: 'pfl_DE' },
  { label: 'Pampanga', value: 'pam_PH' },
  { label: 'Pashto', value: 'ps_AF' },
  { label: 'Persian', value: 'fa_IR' },
  { label: 'Piedmontese', value: 'pms_IT' },
  { label: 'Polish', value: 'pl_PL' },
  { label: 'Portuguese', value: 'pt_PT' },
  { label: 'Punjabi', value: 'pa_IN' },
  { label: 'Quechua', value: 'qu_PE' },
  { label: 'Romanian', value: 'ro_RO' },
  { label: 'Romansh', value: 'rm_CH' },
  { label: 'Russian', value: 'ru_RU' },
  { label: 'Rusyn', value: 'rue_UA' },
  { label: 'Sanskrit', value: 'sa_IN' },
  { label: 'Sardinian', value: 'sc_IT' },
  { label: 'Scots', value: 'sco_GB' },
  { label: 'Scottish Gaelic', value: 'gd_GB' },
  { label: 'Serbian', value: 'sr_RS' },
  { label: 'Serbian (Latin)', value: 'sh_HR' },
  { label: 'Sicilian', value: 'scn_IT' },
  { label: 'Sindhi', value: 'sd_PK' },
  { label: 'Sinhala', value: 'si_LK' },
  { label: 'Slovak', value: 'sk_SK' },
  { label: 'Slovenian', value: 'sl_SI' },
  { label: 'Somali', value: 'so_SO' },
  { label: 'South Azerbaijani', value: 'azb_IR' },
  { label: 'Spanish', value: 'es_ES' },
  { label: 'Sundanese', value: 'su_ID' },
  { label: 'Swahili', value: 'sw_KE' },
  { label: 'Swedish', value: 'sv_SE' },
  { label: 'Tajik', value: 'tg_TJ' },
  { label: 'Tamil', value: 'ta_IN' },
  { label: 'Tatar', value: 'tt_RU' },
  { label: 'Telugu', value: 'te_IN' },
  { label: 'Thai', value: 'th_TH' },
  { label: 'Tibetan', value: 'bo_CN' },
  { label: 'Turkish', value: 'tr_TR' },
  { label: 'Turkmen', value: 'tk_TM' },
  { label: 'Tuvinian', value: 'tyv_RU' },
  { label: 'Ukrainian', value: 'uk_UA' },
  { label: 'Upper Sorbian', value: 'hsb_DE' },
  { label: 'Urdu', value: 'ur_PK' },
  { label: 'Uyghur', value: 'ug_CN' },
  { label: 'Uzbek', value: 'uz_UZ' },
  { label: 'Venetian', value: 'vec_IT' },
  { label: 'Veps', value: 'vep_RU' },
  { label: 'Vietnamese', value: 'vi_VN' },
  { label: 'Volapük', value: 'vo_XX' },
  { label: 'Walloon', value: 'wa_BE' },
  { label: 'Waray', value: 'war_PH' },
  { label: 'Welsh', value: 'cy_GB' },
  { label: 'West Flemish', value: 'vls_BE' },
  { label: 'Western Frisian', value: 'fy_NL' },
  { label: 'Western Mari', value: 'mrj_RU' },
  { label: 'Western Panjabi', value: 'pnb_PK' },
  { label: 'Wu Chinese', value: 'wuu_CN' },
  { label: 'Yakut', value: 'sah_RU' },
  { label: 'Yiddish', value: 'yi_IL' },
  { label: 'Yoruba', value: 'yo_NG' },
  { label: 'Zaza', value: 'diq_TR' }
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
    key: 'run-ocr-handwriting-to-string',
    label: 'OCR · Handwriting to string',
    icon: 'i-lucide-pen-line',
    color: 'primary',
    category: 'AI',
    ai: 'ocr',
    task: 'handwriting-to-string',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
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
    key: 'run-text-keyword-extraction',
    label: 'Text · Keyword extraction',
    icon: 'i-lucide-tag',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'keyword-extraction',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { top: 5 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.top', label: 'Top keywords', type: 'number', min: 1, expression: true, hint: 'Number of keywords to return', group: 'Text' },
      { name: 'params.lang', label: 'Language', type: 'select', options: KEYWORD_EXTRACTION_LANGS, expression: true, hint: 'Leave empty to detect the language of each text', group: 'Text' },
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
      { name: 'params.question', label: 'Question', type: 'text', expression: true, hint: 'Question to answer from the input context (the answer is a passage of it, never generated)', group: 'Text' },
      { name: 'params.min-score', label: 'Min score', type: 'number', min: 0, max: 1, expression: true, hint: 'Optional (0-1): below it the answer is reported as not found', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-similarity',
    label: 'Text · Similarity',
    icon: 'i-lucide-scale',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'similarity',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { sentences: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.sentences', label: 'Sentences', type: 'tags', expression: true, hint: 'Sentences to compare against the input (one sentence = paraphrase check)', group: 'Text' },
      { name: 'params.threshold', label: 'Threshold', type: 'number', min: 0, max: 1, expression: true, hint: 'Optional (0-1): adds match = score >= threshold to each result, e.g. 0.8 for paraphrases', group: 'Text' },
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
    key: 'run-text-zero-shot-classification-xx',
    label: 'Text · Zero-shot classification',
    icon: 'i-lucide-list-filter',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'zero-shot-classification-xx',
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
    key: 'run-text-zero-shot-classification-en',
    label: 'Text · Zero-shot classification (English)',
    icon: 'i-lucide-list-filter',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'zero-shot-classification-en',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { labels: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'Labels', type: 'tags', expression: true, hint: 'Possible class labels (English, faster than the multilingual model)', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-pii-detection',
    label: 'Text · PII detection',
    icon: 'i-lucide-shield-alert',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'pii-detection',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'PII types', type: 'tags', expression: true, hint: 'Leave empty for the default list (person, email, phone number, address, iban...)', group: 'Text' },
      { name: 'params.threshold', label: 'Threshold', type: 'number', min: 0, max: 1, expression: true, hint: 'Minimum confidence (0-1, default 0.5)', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-entity-extraction',
    label: 'Text · Entity extraction',
    icon: 'i-lucide-tags',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'entity-extraction',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { labels: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'Entity types', type: 'tags', required: true, expression: true, hint: 'Any entity types, e.g. product, invoice number, contract date', group: 'Text' },
      { name: 'params.threshold', label: 'Threshold', type: 'number', min: 0, max: 1, expression: true, hint: 'Minimum confidence (0-1, default 0.5)', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-structured-extraction',
    label: 'Text · Structured extraction',
    icon: 'i-lucide-braces',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'structured-extraction',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { template: {} } },
    formFields: [
      RUN_INPUT,
      { name: 'params.template', label: 'Template', type: 'json', required: true, hint: 'JSON template to fill, e.g. { "invoice_number": "", "total": "", "items": [] }', group: 'Text' },
      { name: 'params.examples', label: 'Examples', type: 'json', hint: 'Optional: [{ "input": "...", "output": { ... } }]', group: 'Text' },
      { name: 'params.max-tokens', label: 'Max tokens', type: 'number', min: 1, expression: true, hint: 'Maximum generated tokens (default 512)', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-embedding',
    label: 'Text · Embedding',
    icon: 'i-lucide-grid-3x3',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'embedding',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.normalize', label: 'Normalize', type: 'switch', expression: true, hint: 'Unit-length vectors (default on), cosine = dot product', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-few-shot-classification',
    label: 'Text · Few-shot classification',
    icon: 'i-lucide-list-checks',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'few-shot-classification',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { examples: {} } },
    formFields: [
      RUN_INPUT,
      { name: 'params.examples', label: 'Examples', type: 'json', required: true, hint: 'Example texts per label: { "billing": ["refund please"], "delivery": ["parcel late"] }', group: 'Text' },
      { name: 'params.threshold', label: 'Threshold', type: 'number', min: 0, max: 1, expression: true, hint: 'Optional (0-1): below it, label is null', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-address-parsing',
    label: 'Text · Address parsing',
    icon: 'i-lucide-map-pin',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'address-parsing',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.language', label: 'Language', type: 'text', expression: true, hint: 'Optional ISO 639-1 hint, e.g. fr', group: 'Text' },
      { name: 'params.country', label: 'Country', type: 'text', expression: true, hint: 'Optional ISO 3166-1 alpha-2 hint, e.g. FR', group: 'Text' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-text-value-normalization',
    label: 'Text · Value normalization',
    icon: 'i-lucide-wand-sparkles',
    color: 'primary',
    category: 'AI',
    ai: 'text',
    task: 'value-normalization',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { type: 'date' } },
    formFields: [
      RUN_INPUT,
      { name: 'params.type', label: 'Value type', type: 'select', options: VALUE_TYPES, required: true, expression: true, group: 'Text' },
      { name: 'params.lang', label: 'Language', type: 'text', expression: true, hint: 'Optional ISO 639-1 hint, e.g. fr', group: 'Text' },
      { name: 'params.date-order', label: 'Date order', type: 'select', options: DATE_ORDERS, expression: true, hint: 'For ambiguous dates like 03/04/2026', group: 'Text' },
      { name: 'params.currency', label: 'Default currency', type: 'text', expression: true, hint: 'ISO 4217 code used when the text has none, e.g. EUR', group: 'Text' },
      { name: 'params.timezone', label: 'Timezone', type: 'text', expression: true, hint: 'Optional, e.g. Europe/Paris', group: 'Text' },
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
    key: 'run-image-zero-shot-classification',
    label: 'Image · Zero-shot classification',
    icon: 'i-lucide-image-play',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'zero-shot-classification',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { labels: [] } },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'Labels', type: 'tags', required: true, expression: true, hint: 'Possible labels, in any language', group: 'Image' },
      { name: 'params.template', label: 'Template', type: 'text', expression: true, hint: 'Optional sentence with {}, e.g. a photo of {}.', group: 'Image' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-barcode-reading',
    label: 'Image · Barcode reading',
    icon: 'i-lucide-scan-barcode',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'barcode-reading',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.formats', label: 'Formats', type: 'tags', expression: true, hint: 'Leave empty for all, e.g. QRCode, EAN13, Code128, DataMatrix', group: 'Image' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-image-anonymization',
    label: 'Image · Anonymization',
    icon: 'i-lucide-venetian-mask',
    color: 'success',
    category: 'AI',
    ai: 'image',
    task: 'anonymization',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.method', label: 'Method', type: 'select', options: ANONYMIZATION_METHODS, expression: true, hint: 'How faces are hidden (default blur)', group: 'Image' },
      { name: 'params.threshold', label: 'Threshold', type: 'number', min: 0, max: 1, expression: true, hint: 'Face detection confidence (0-1, default 0.6)', group: 'Image' },
      { name: 'params.format', label: 'Format', type: 'select', options: IMAGE_FORMATS, expression: true, hint: 'Output image format (default: same as input)', group: 'Image' },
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
    key: 'run-audio-speaker-diarization',
    label: 'Audio · Speaker diarization',
    icon: 'i-lucide-users',
    color: 'warning',
    category: 'AI',
    ai: 'audio',
    task: 'speaker-diarization',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.speakers', label: 'Speakers', type: 'number', min: 1, max: 20, expression: true, hint: 'Exact number of speakers, when known', group: 'Audio' },
      { name: 'params.max-speakers', label: 'Max speakers', type: 'number', min: 1, max: 20, expression: true, hint: 'Upper bound when the number is unknown (default 8)', group: 'Audio' },
      { name: 'params.language', label: 'Language', type: 'text', expression: true, hint: 'Optional ISO 639-1 code (default: detected)', group: 'Audio' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-document-parsing',
    label: 'Document · Parsing',
    icon: 'i-lucide-file-search',
    color: 'info',
    category: 'AI',
    ai: 'document',
    task: 'parsing',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.format', label: 'Format', type: 'select', options: DOCUMENT_FORMATS, expression: true, hint: 'Output format (default markdown)', group: 'Document' },
      { name: 'params.ocr', label: 'OCR', type: 'switch', expression: true, hint: 'Read scanned pages and pictures (default on)', group: 'Document' },
      { name: 'params.max-pages', label: 'Max pages', type: 'number', min: 1, expression: true, group: 'Document' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-document-table-extraction',
    label: 'Document · Table extraction',
    icon: 'i-lucide-table',
    color: 'info',
    category: 'AI',
    ai: 'document',
    task: 'table-extraction',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.ocr', label: 'OCR', type: 'switch', expression: true, hint: 'Read scanned pages and pictures (default on)', group: 'Document' },
      { name: 'params.max-pages', label: 'Max pages', type: 'number', min: 1, expression: true, group: 'Document' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-data-anomaly-detection',
    label: 'Data · Anomaly detection',
    icon: 'i-lucide-triangle-alert',
    color: 'secondary',
    category: 'AI',
    ai: 'data',
    task: 'anomaly-detection',
    supportsOnError: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.contamination', label: 'Contamination', type: 'number', min: 0, max: 0.5, expression: true, hint: 'Expected share of outliers (0-0.5), leave empty for auto. Uses all rows of the step.', group: 'Data' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-data-forecasting',
    label: 'Data · Forecasting',
    icon: 'i-lucide-chart-line',
    color: 'secondary',
    category: 'AI',
    ai: 'data',
    task: 'forecasting',
    supportsOnError: true,
    supportsScopeRow: true,
    defaultParams: { input: '', output: {}, params: { horizon: 7 } },
    formFields: [
      RUN_INPUT,
      { name: 'params.horizon', label: 'Horizon', type: 'number', min: 1, max: 366, required: true, expression: true, hint: 'Number of future points; the input is a series (array of numbers)', group: 'Data' },
      { name: 'params.quantiles', label: 'Quantiles', type: 'json', hint: 'Optional, default [0.1, 0.5, 0.9]', group: 'Data' },
      RUN_OUTPUT
    ]
  },
  {
    key: 'run-data-column-type-detection',
    label: 'Data · Column type detection',
    icon: 'i-lucide-table-properties',
    color: 'secondary',
    category: 'AI',
    ai: 'data',
    task: 'column-type-detection',
    supportsOnError: true,
    defaultParams: { input: '', output: {} },
    formFields: [
      RUN_INPUT,
      { name: 'params.labels', label: 'Extra types', type: 'tags', expression: true, hint: 'Extra semantic types, e.g. product, company. Uses all rows of the step.', group: 'Data' },
      { name: 'params.sample', label: 'Sample', type: 'number', min: 1, max: 5000, expression: true, hint: 'Max distinct values checked by the model (default 200)', group: 'Data' },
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
