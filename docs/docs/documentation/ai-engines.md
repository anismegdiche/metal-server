---
description: "Metal:Middleware, ETL & AI in One Place. Empower your projects with a free open-source data transformation solution"
---

# AI Engines Configurations

This section outlines the AI engines and their supported tasks in the Metal platform. The AI module provides a unified interface for various AI tasks across different domains including OCR, text processing, image analysis, and audio processing.

## Server Configuration

To enable AI capabilities in your Metal server, configure the following in your server configuration file:

**Example:**

```yaml
server:
  # ... other server configurations ...
  ai-engines:
    docker-url: unix:///var/run/docker.sock
    engines-url: http://127.0.0.1:5000
```

::: tip ℹ️ NOTE
For complete configuration, please see [AI Engines Server Configuration](config-yml#ai-engines)
:::

## Engine Images build

Upon initialization, Metal validates the availability of AI Engine images and automatically provisions any missing image.

To manually pre-build these images before starting the server, execute the following command; this process will generate the required images and exit upon completion.

```bash
npm run prod:build-ai-images
```

## Engines

Metal supports multiple AI engines (text, image, audio, ocr, document, data) that can be run as separate services.
> **Model licenses:** default models are selected for commercial-use compatibility (this project may become paid). See [THIRD_PARTY_MODELS.md](../../../THIRD_PARTY_MODELS.md) for verified licenses, pinned revisions, and attribution/share-alike obligations. Do not ship non-commercial (CC-BY-NC*) or no-license models as defaults.
When using `run` command in plans, you can specify the AI engine using `ai` parameter.

Available AI engines:

| Value      | Description                               |
| ---------- | ----------------------------------------- |
| `text`     | Text Processing                           |
| `image`    | Image Processing                          |
| `audio`    | Audio Processing                          |
| `ocr`      | OCR Processing                            |
| `document` | Document (PDF / scanned pages) Processing |
| `data`     | Numeric / tabular data Processing         |

**Example Service Configuration**

Each AI service follows this basic configuration structure:

```yaml
version: "0.5"

server:
  ...
  ai-engines:
    engines-url: http://127.0.0.1:5000
```

## Tasks Configuration

Each AI Engine comes with a set of tasks that can be configured in `task` within the `run` command in plan.

### `ocr` (Optical Character Recognition)

OCR (Optical Character Recognition) is an AI Engine that can be used to extract text from images.

**Tasks**:
| Task Name               | Description                                 |
| ----------------------- | ------------------------------------------- |
| `image-to-string`       | Extract text from images                    |
| `handwriting-to-string` | Read handwritten text from images (English) |

#### `image-to-string`

Extract text from images with support for multiple languages.

**Supported Languages:** Arabic (`ar_AR`), Chinese (Simplified) (`zh_CN`), Chinese (Traditional) (`zh_TW`), German (`de_DE`), English (`en_EN`), French (`fr_FR`), Italian (`it_IT`), Japanese (`ja_JP`), Korean (`ko_KR`), Portuguese (`pt_PT`), Russian (`ru_RU`), Spanish (`es_ES`)

**Parameters**:

| Parameter | Type   | Required | Description                                          |
| --------- | ------ | -------- | ---------------------------------------------------- |
| `lang`    | string | N        | Language to use for OCR processing. Default: `en_EN` |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: ocr
>           task: image-to-string
>           params:
>             lang: en_EN
>           input: content
>           output:
>             text: ${{ $result.ocr.text }}
> ```

**Output:**

```json
{
  "ocr": {
    "text": "This is a sample text extracted from the image using OCR technology.",
    "lang": "en_EN"
  }
}
```

`ocr` object contains the following properties:

| Property | Type   | Description                                   |
| -------- | ------ | --------------------------------------------- |
| `text`   | string | The extracted text from the image             |
| `lang`   | string | The language ISO code used for OCR processing |

#### `handwriting-to-string`

Read handwritten text from an image (English). The page is split into lines, every line is recognized with TrOCR and the lines are joined top-to-bottom with a newline.

**Parameters**

None.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: ocr
>           task: handwriting-to-string
>           input: image_data # Base64-encoded image
>           output:
>             text: ${{ $result.ocr.text }}
> ```

**Output:**

```json
{
  "ocr": {
    "text": "Dear Sir,\nthank you for your order.",
    "lines": [
      { "text": "Dear Sir,", "box": { "xmin": 42, "ymin": 30, "xmax": 310, "ymax": 61 } },
      { "text": "thank you for your order.", "box": { "xmin": 40, "ymin": 72, "xmax": 460, "ymax": 104 } }
    ]
  }
}
```

`ocr` object contains the following properties:

| Property | Type   | Description                                 |
| -------- | ------ | ------------------------------------------- |
| `text`   | string | The recognized text, lines joined with `\n` |
| `lines`  | array  | One entry per detected line, top-to-bottom  |

Each item of `lines` contains `text` (string) and `box` (`xmin`, `ymin`, `xmax`, `ymax` in pixels).

### `text` (Text Processing)

Text Processing is an AI Engine that provides various natural language processing capabilities.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a string.
:::

**Tasks**:

| Task Name                     | Description                           |
| ----------------------------- | ------------------------------------- |
| `emotion-detection-en`           | Detect emotions in text               |
| `keyword-extraction-xx`          | Extract important keywords            |
| `language-detection-xx`          | Detect the language of the text       |
| `question-answering-xx`          | Answer questions based on context     |
| `similarity-xx`                  | Semantic similarity, paraphrases      |
| `sentiment-analysis-xx`          | Analyze sentiment in text             |
| `summarization-en`               | Generate text summaries (English)     |
| `toxicity-detection-en`          | Detect toxic content                  |
| `translation-xx`                 | Text translation                      |
| `zero-shot-classification-xx` | Zero-shot classification (Multilang)  |
| `zero-shot-classification-en` | Zero-shot classification (English)    |
| `pii-detection-xx`               | Find and mask personal data           |
| `entity-extraction-xx`           | Extract entities with your own types  |
| `structured-extraction-xx`       | Fill a JSON template from free text   |
| `few-shot-classification-xx`     | Classify by labelled examples         |
| `address-parsing-xx`             | Split a postal address into parts     |
| `value-normalization-xx`         | Messy dates, amounts, numbers → typed |

#### `emotion-detection-en`

Detect emotions in text.

**Parameters**

| Parameter | Type         | Default value | Required | Description                      |
| --------- | ------------ | ------------- | -------- | -------------------------------- |
| `top`     | number (1-6) | `6`           | N        | Number of top emotions to return |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: emotion-detection-en
>           params:
>             top: 6
>           input: content # "I'm not confident with this project!"
>           output:
>             positive: ${{ $result.emotion.joy ?? 0 }}
>             negative: ${{ $result.emotion.anger ?? 0 }}
> ```

**Output**

```json
{
  "emotion": {
    "sadness": 0.0012,
    "joy": 0.0,
    "love": 0.0,
    "anger": 0.0017,
    "fear": 0.9764,
    "surprise": 0.0207
  }
}
```

`emotion` object contains the following properties (default model: `bhadresh-savani/distilbert-base-uncased-emotion`, Apache-2.0, English):

| Property   | Type   | Description                    |
| ---------- | ------ | ------------------------------ |
| `sadness`  | number | Probability score for sadness  |
| `joy`      | number | Probability score for joy      |
| `love`     | number | Probability score for love     |
| `anger`    | number | Probability score for anger    |
| `fear`     | number | Probability score for fear     |
| `surprise` | number | Probability score for surprise |

#### `keyword-extraction-xx`

Extract important keywords (one- or two-word phrases) from text. By default the language of each text is detected automatically, so rows in different languages can be processed in the same step. Set `lang` to force one language for every row.

**Supported Languages:** Arabic (`ar_AR`), Armenian (`hy_AM`), Breton (`br_FR`), Bulgarian (`bg_BG`), Chinese (Simplified) (`zh_CN`), Croatian (`hr_HR`), Czech (`cs_CZ`), Danish (`da_DK`), Dutch (`nl_NL`), English (`en_EN`), Estonian (`et_EE`), Finnish (`fi_FI`), French (`fr_FR`), German (`de_DE`), Greek (`el_GR`), Hindi (`hi_IN`), Hungarian (`hu_HU`), Indonesian (`id_ID`), Italian (`it_IT`), Japanese (`ja_JP`), Latvian (`lv_LV`), Lithuanian (`lt_LT`), Norwegian (`no_NO`), Persian (`fa_IR`), Polish (`pl_PL`), Portuguese (`pt_PT`), Romanian (`ro_RO`), Russian (`ru_RU`), Slovak (`sk_SK`), Slovenian (`sl_SI`), Spanish (`es_ES`), Swedish (`sv_SE`), Turkish (`tr_TR`), Ukrainian (`uk_UA`)

Any other code returned by [`language-detection-xx`](#language-detection) is also accepted; the language of each text is then detected instead.

**Parameters**

| Parameter | Type   | Default value | Required | Description                                                        |
| --------- | ------ | ------------- | -------- | ------------------------------------------------------------------ |
| `top`     | number | `5`           | N        | Number of keywords to return                                       |
| `lang`    | string | _detected_    | N        | Language code of the texts. Omit it to detect each text's language |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: keyword-extraction-xx
>           params:
>             top: 10
>             lang: en_EN # optional, omit to detect each text's language
>           input: content # The Importance of Testing in the Medical Field and Product Development
>           output:
>             keywords: ${{ $result.keywords.join(',') }}
> ```

**Output**

```json
{
  "keywords": ["testing", "medical field", "product development"]
}
```

| Property   | Type  | Description                                                                               |
| ---------- | ----- | ----------------------------------------------------------------------------------------- |
| `keywords` | array | an array of strings representing the extracted keywords, best first (at most `top` items) |

#### `language-detection-xx`

Detect the language of the text.

**Supported Languages:** Afrikaans (`af_ZA`), Alemannic (`als_XX`), Amharic (`am_ET`), Aragonese (`an_ES`), Arabic (`ar_AR`), Egyptian Arabic (`arz_EG`), Assamese (`as_IN`), Asturian (`ast_ES`), Avaric (`av_RU`), Azerbaijani (`az_AZ`), South Azerbaijani (`azb_IR`), Bashkir (`ba_RU`), Bavarian (`bar_DE`), Central Bikol (`bcl_PH`), Belarusian (`be_BY`), Bulgarian (`bg_BG`), Bhojpuri (`bh_IN`), Bangla (`bn_IN`), Tibetan (`bo_CN`), Bishnupriya (`bpy_IN`), Breton (`br_FR`), Bosnian (`bs_BA`), Buriat (`bxr_RU`), Catalan (`ca_ES`), Chavacano (`cbk_PH`), Chechen (`ce_RU`), Cebuano (`ceb_PH`), Central Kurdish (`ckb_IQ`), Corsican (`co_FR`), Czech (`cs_CZ`), Chuvash (`cv_RU`), Welsh (`cy_GB`), Danish (`da_DK`), German (`de_DE`), Zazaki (`diq_TR`), Lower Sorbian (`dsb_DE`), Doteli (`dty_NP`), Divehi (`dv_MV`), Greek (`el_GR`), Emilian-Romagnol (`eml_IT`), English (`en_EN`), Esperanto (`eo_XX`), Spanish (`es_ES`), Estonian (`et_EE`), Basque (`eu_ES`), Persian (`fa_IR`), Finnish (`fi_FI`), French (`fr_FR`), Northern Frisian (`frr_DE`), Western Frisian (`fy_NL`), Irish (`ga_IE`), Scottish Gaelic (`gd_GB`), Galician (`gl_ES`), Guarani (`gn_PY`), Goan Konkani (`gom_IN`), Gujarati (`gu_IN`), Manx (`gv_IM`), Hebrew (`he_IL`), Hindi (`hi_IN`), Fiji Hindi (`hif_FJ`), Croatian (`hr_HR`), Upper Sorbian (`hsb_DE`), Haitian Creole (`ht_HT`), Hungarian (`hu_HU`), Armenian (`hy_AM`), Interlingua (`ia_XX`), Indonesian (`id_ID`), Interlingue (`ie_XX`), Iloko (`ilo_PH`), Ido (`io_XX`), Icelandic (`is_IS`), Italian (`it_IT`), Japanese (`ja_JP`), Lojban (`jbo_XX`), Javanese (`jv_ID`), Georgian (`ka_GE`), Kazakh (`kk_KZ`), Khmer (`km_KH`), Kannada (`kn_IN`), Korean (`ko_KR`), Karachay-Balkar (`krc_RU`), Kurdish (`ku_TR`), Komi (`kv_RU`), Cornish (`kw_GB`), Kyrgyz (`ky_KG`), Latin (`la_VA`), Luxembourgish (`lb_LU`), Lezghian (`lez_RU`), Limburgish (`li_NL`), Lombard (`lmo_IT`), Lao (`lo_LA`), Northern Luri (`lrc_IR`), Lithuanian (`lt_LT`), Latvian (`lv_LV`), Maithili (`mai_IN`), Malagasy (`mg_MG`), Eastern Mari (`mhr_RU`), Minangkabau (`min_ID`), Macedonian (`mk_MK`), Malayalam (`ml_IN`), Mongolian (`mn_MN`), Marathi (`mr_IN`), Western Mari (`mrj_RU`), Malay (`ms_MY`), Maltese (`mt_MT`), Mirandese (`mwl_PT`), Burmese (`my_MM`), Erzya (`myv_RU`), Mazanderani (`mzn_IR`), Nahuatl (`nah_MX`), Neapolitan (`nap_IT`), Low German (`nds_DE`), Nepali (`ne_NP`), Newari (`new_NP`), Dutch (`nl_NL`), Norwegian Nynorsk (`nn_NO`), Norwegian (`no_NO`), Occitan (`oc_FR`), Odia (`or_IN`), Ossetic (`os_RU`), Punjabi (`pa_IN`), Pampanga (`pam_PH`), Palatine German (`pfl_DE`), Polish (`pl_PL`), Piedmontese (`pms_IT`), Western Punjabi (`pnb_PK`), Pashto (`ps_AF`), Portuguese (`pt_PT`), Quechua (`qu_PE`), Romansh (`rm_CH`), Romanian (`ro_RO`), Russian (`ru_RU`), Rusyn (`rue_UA`), Sanskrit (`sa_IN`), Yakut (`sah_RU`), Sardinian (`sc_IT`), Sicilian (`scn_IT`), Scots (`sco_GB`), Sindhi (`sd_PK`), Serbo-Croatian (`sh_HR`), Sinhala (`si_LK`), Slovak (`sk_SK`), Slovenian (`sl_SI`), Somali (`so_SO`), Albanian (`sq_AL`), Serbian (`sr_RS`), Sundanese (`su_ID`), Swedish (`sv_SE`), Swahili (`sw_KE`), Tamil (`ta_IN`), Telugu (`te_IN`), Tajik (`tg_TJ`), Thai (`th_TH`), Turkmen (`tk_TM`), Tagalog (`tl_XX`), Turkish (`tr_TR`), Tatar (`tt_RU`), Tuvan (`tyv_RU`), Uyghur (`ug_CN`), Ukrainian (`uk_UA`), Urdu (`ur_PK`), Uzbek (`uz_UZ`), Venetian (`vec_IT`), Veps (`vep_RU`), Vietnamese (`vi_VN`), West Flemish (`vls_BE`), Volapük (`vo_XX`), Walloon (`wa_BE`), Waray (`war_PH`), Wu Chinese (`wuu_CN`), Kalmyk (`xal_RU`), Mingrelian (`xmf_GE`), Yiddish (`yi_IL`), Yoruba (`yo_NG`), Cantonese (`yue_HK`), Chinese (`zh_CN`)

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: language-detection-xx
>           input: content # "Hallo, wie geht es dir?"
>           output:
>             lang_code: ${{ $result.language.code }}
> ```

**Output**

```json
{
  "language": {
    "code": "de_DE",
    "score": 0.9953
  }
}
```

`language` object contains the following properties:

| Property | Type   | Description                       |
| -------- | ------ | --------------------------------- |
| `code`   | string | ISO language code (e.g., 'de_DE') |
| `score`  | number | Confidence score of the detection |

#### `question-answering-xx`

Extract the passage of the input that answers a question. The engine is **extractive**: it returns a literal span of the input, so the answer has to be written there already — it never rewrites, summarizes or infers one. When the input does not hold the answer, it reports `found: false` instead of guessing, which is what makes the task safe for a field that must be empty rather than wrong (a sender name, an order number).

The context is the step's `input`; `question` is a parameter. Add `scope: row` to answer the same question against every row's text.

**Supported Languages:** the model (`deepset/xlm-roberta-base-squad2`) is multilingual (`xlm-roberta-base`), fine-tuned on English SQuAD 2.0 and evaluated by its authors on English (74.0% exact match, 77.2% F1) and German (MLQA / XQuAD). English and French measured ~78% and ~76% answer accuracy on bilingual email/ticket text; other languages are untested, so translate first when in doubt.

**Parameters**

| Parameter   | Type   | Required | Description                                                                       |
| ----------- | ------ | -------- | --------------------------------------------------------------------------------- |
| `question`  | string | Y        | The question to answer from the input (non-empty)                                 |
| `min-score` | number | N        | Between `0` and `1`. Below it the best span is reported as not found (e.g. `0.3`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: question-answering-xx
>           input: context # Paris is the capital of France. It is known for its beautiful architecture and rich history.
>           params:
>             question: What is the capital of this country?
>           output:
>             answer: ${{ $result.answer.text }}
>             found: ${{ $result.answer.found }}
>             score: ${{ $result.answer.score }}
> ```

**Output**

```json
{
  "answer": {
    "text": "Paris",
    "score": 0.9995,
    "start": 0,
    "end": 5,
    "found": true
  }
}
```

`answer` object contains the following properties:

| Property | Type    | Description                                                                    |
| -------- | ------- | ------------------------------------------------------------------------------ |
| `text`   | string  | The extracted answer, a verbatim passage of the context (`""` when not found)  |
| `score`  | number  | Confidence score of the answer (0.0 to 1.0), also kept when `found` is `false` |
| `start`  | number  | Start position of the answer in the context (`0` when not found)               |
| `end`    | number  | End position of the answer in the context (`0` when not found)                 |
| `found`  | boolean | `true` when the context answers the question; `false` when it does not         |

**Empty instead of wrong:** write a field only when the answer was found, so a missing answer becomes `null` and never a made-up value:

> ```yaml
>           output:
>             sender: ${{ $result.answer.found ? $result.answer.text : null }}
> ```

A context longer than 50,000 characters is refused per row with an `error` while the other rows of the step still succeed; the step's `on-error` handling applies.

**OCR → question answering:** read a scanned email or a photo, then extract one field from its text:

> ```yaml
> plans:
>   scan-to-order:
>     steps:
>       - run:
>           ai: ocr
>           task: image-to-string
>           input: content # <Order image in Base64>
>           params:
>             lang: en_EN
>           output:
>             text: ${{ $result.ocr.text }}
>       - run:
>           ai: text
>           task: question-answering-xx
>           input: text
>           params:
>             question: What is the order number?
>           output:
>             order_number: ${{ $result.answer.found ? $result.answer.text : null }}
> ```

#### `similarity-xx`

Score how close the input text is in meaning to each candidate sentence (cosine similarity, multilingual: texts in different languages can be compared). Use a single sentence and a `threshold` for **paraphrase detection**.

**Parameters**

| Parameter   | Type     | Required | Description                                                                              |
| ----------- | -------- | -------- | ---------------------------------------------------------------------------------------- |
| `sentences` | string[] | Y        | Sentences to compare against the input (at least one)                                    |
| `threshold` | number   | N        | Between `0` and `1`. When set, each result gets `match: score >= threshold` (e.g. `0.8`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: similarity-xx
>           input: source_sentence # "That is a happy person"
>           params:
>             sentences:
>               - That is a happy dog
>               - That is a very happy person
>               - Today is a sunny day
>           output:
>             best: ${{ $result.similarity[0].sentence }}
>             best_score: ${{ $result.similarity[0].score }}
> ```

**Paraphrase detection example:**

> ```yaml
>       - run:
>           ai: text
>           task: similarity-xx
>           input: content # "Le chat dort sur le canapé"
>           params:
>             sentences:
>               - The cat is sleeping on the sofa
>             threshold: 0.8
>           output:
>             is_paraphrase: ${{ $result.similarity[0].match }}
>             score: ${{ $result.similarity[0].score }}
> ```

**Output**

```json
{
  "similarity": [
    {
      "sentence": "That is a very happy person",
      "score": 0.9553,
      "rank": 1
    },
    {
      "sentence": "That is a happy dog",
      "score": 0.6384,
      "rank": 2
    },
    {
      "sentence": "Today is a sunny day",
      "score": 0.3922,
      "rank": 3
    }
  ]
}
```

The `similarity-xx` output is an array, best match first, with the following properties:

| Property   | Type    | Description                                        |
| ---------- | ------- | -------------------------------------------------- |
| `sentence` | string  | The candidate sentence                             |
| `score`    | number  | Similarity with the input, from `0.0` to `1.0`     |
| `rank`     | number  | Rank among the candidates (`1` = most similar)     |
| `match`    | boolean | Only when `threshold` is set: `score >= threshold` |

#### `sentiment-analysis-xx`

Analyze sentiment in text.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: sentiment-analysis-xx
>           input: content  # I love using this service!
>           output:
>             sentiment_label: ${{ $result.sentiment.label }}
>             sentiment_score: ${{ $result.sentiment.score }}
> ```

**Output**

```json
{
  "sentiment": {
    "label": "positive",
    "score": 0.6533908843994141
  }
}
```

**Output Data**

`sentiment` object contains the following properties (default model: `lxyuan/distilbert-base-multilingual-cased-sentiments-student`, Apache-2.0):

| Key     | Type   | Description                                                                   |
| ------- | ------ | ----------------------------------------------------------------------------- |
| `label` | string | The sentiment label (`positive`, `neutral`, `negative`)                       |
| `score` | number | Confidence score of the sentiment                                             |

#### `summarization-en`

Generate text summaries.

**Parameters**

| Parameter    | Type   | Description                   |
| ------------ | ------ | ----------------------------- |
| `min-length` | number | Minimum length of the summary |
| `max-length` | number | Maximum length of the summary |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: summarization-en
>           params:
>             min-length: 10
>             max-length: 20
>           input: long_text_content # "Artificial intelligence is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans. AI research has been defined as the field of study of intelligent agents, which refers to any system that perceives its environment and takes actions that maximize its chance of achieving its goals."
>           output:
>             summary: ${{ $result.summary.text }}
> ```

**Output**

```json
{
  "summary": {
    "text": "AI is intelligence demonstrated by machines, as opposed to natural intelligence displayed by animals including humans."
  }
}
```

**Output Data**

`summary` object contains the following properties:

| Key    | Type   | Description                |
| ------ | ------ | -------------------------- |
| `text` | string | The generated summary text |

#### `toxicity-detection-en`

Detect toxic content in text with the following types of toxicity:

- `toxic`: Content that is generally rude, disrespectful, or unreasonable, likely to make someone leave a discussion
- `severe_toxic`: Extremely hostile or hateful language that goes beyond general toxicity, often involving intense aggression or dehumanization
- `obscene`: Use of profanity, curse words, or vulgar language that may be offensive in formal or public contexts
- `threat`: Statements that convey intent to cause harm or danger to an individual or group, whether direct or indirect
- `insult`: Personal attacks, mockery, or derogatory remarks aimed at belittling someone
- `identity_hate`: Hostile content targeting individuals or groups based on attributes such as race, religion, gender, sexual orientation, or other protected characteristics

**Parameters**

| Parameter | Type   | Description                                  |
| --------- | ------ | -------------------------------------------- |
| `top`     | number | Number of top toxicity predictions to return |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: toxicity-detection-en
>           params:
>             top: 3
>           input: content
>           output:
>             toxicity: toxicity
> ```

**Output**

```json
{
  "toxicity": {
    "toxic": 0.9961523413658142,
    "insult": 0.9055920839309692,
    "obscene": 0.9740362763404846,
    "identity_hate": 0.7695426940917969,
    "threat": 0.7240217924118042,
    "severe_toxic": 0.6533908843994141
  }
}
```

**Output Data**

`toxicity` object contains the following properties:

| Key             | Type   | Description             |
| --------------- | ------ | ----------------------- |
| `toxic`         | number | The toxicity score      |
| `insult`        | number | The insult score        |
| `obscene`       | number | The obscene score       |
| `identity_hate` | number | The identity hate score |
| `threat`        | number | The threat score        |
| `severe_toxic`  | number | The severe toxic score  |

#### `translation-xx`

Translate text between languages (M2M100, 100 languages).

**Supported Languages**: Afrikaans (`af_ZA`), Amharic (`am_ET`), Arabic (`ar_AR`), Asturian (`ast_ES`), Azerbaijani (`az_AZ`), Bashkir (`ba_RU`), Belarusian (`be_BY`), Bulgarian (`bg_BG`), Bengali (`bn_IN`), Breton (`br_FR`), Bosnian (`bs_BA`), Catalan (`ca_ES`), Cebuano (`ceb_PH`), Czech (`cs_CZ`), Welsh (`cy_GB`), Danish (`da_DK`), German (`de_DE`), Greek (`el_GR`), English (`en_EN`), Spanish (`es_ES`), Estonian (`et_EE`), Persian (`fa_IR`), Fulah (`ff_SN`), Finnish (`fi_FI`), French (`fr_FR`), Western Frisian (`fy_NL`), Irish (`ga_IE`), Scottish Gaelic (`gd_GB`), Galician (`gl_ES`), Gujarati (`gu_IN`), Hausa (`ha_NG`), Hebrew (`he_IL`), Hindi (`hi_IN`), Croatian (`hr_HR`), Haitian Creole (`ht_HT`), Hungarian (`hu_HU`), Armenian (`hy_AM`), Indonesian (`id_ID`), Igbo (`ig_NG`), Iloko (`ilo_PH`), Icelandic (`is_IS`), Italian (`it_IT`), Japanese (`ja_JP`), Javanese (`jv_ID`), Georgian (`ka_GE`), Kazakh (`kk_KZ`), Khmer (`km_KH`), Kannada (`kn_IN`), Korean (`ko_KR`), Luxembourgish (`lb_LU`), Ganda (`lg_UG`), Lingala (`ln_CD`), Lao (`lo_LA`), Lithuanian (`lt_LT`), Latvian (`lv_LV`), Malagasy (`mg_MG`), Macedonian (`mk_MK`), Malayalam (`ml_IN`), Mongolian (`mn_MN`), Marathi (`mr_IN`), Malay (`ms_MY`), Burmese (`my_MM`), Nepali (`ne_NP`), Dutch (`nl_NL`), Norwegian (`no_NO`), Northern Sotho (`ns_ZA`), Occitan (`oc_FR`), Odia (`or_IN`), Punjabi (`pa_IN`), Polish (`pl_PL`), Pashto (`ps_AF`), Portuguese (`pt_PT`), Romanian (`ro_RO`), Russian (`ru_RU`), Sindhi (`sd_PK`), Sinhala (`si_LK`), Slovak (`sk_SK`), Slovenian (`sl_SI`), Somali (`so_SO`), Albanian (`sq_AL`), Serbian (`sr_RS`), Swati (`ss_SZ`), Sundanese (`su_ID`), Swedish (`sv_SE`), Swahili (`sw_KE`), Tamil (`ta_IN`), Thai (`th_TH`), Tagalog (`tl_XX`), Tswana (`tn_ZA`), Turkish (`tr_TR`), Ukrainian (`uk_UA`), Urdu (`ur_PK`), Uzbek (`uz_UZ`), Vietnamese (`vi_VN`), Wolof (`wo_SN`), Xhosa (`xh_ZA`), Yiddish (`yi_IL`), Yoruba (`yo_NG`), Chinese (`zh_CN` / `zh_TW`), Zulu (`zu_ZA`)

**Parameters**

| Parameter | Type   | Description                          |
| --------- | ------ | ------------------------------------ |
| `source`  | string | Source language code (e.g., 'en_EN') |
| `target`  | string | Target language code (e.g., 'fr_FR') |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: translation-xx
>           params:
>             source: en_EN
>             target: ar_AR
>           input: content # "Hello, how are you?"
>           output:
>             translated: ${{ $result.translation.text }}
> ```

**Output**

```json
{
  "translation": {
    "text": "مرحبا كيف حالك؟",
    "source": "en_EN",
    "target": "ar_AR"
  }
}
```

**Output Data**

`translation-xx` object contains the following properties:

| Key      | Type   | Description              |
| -------- | ------ | ------------------------ |
| `text`   | string | The translated text      |
| `source` | string | The source language code |
| `target` | string | The target language code |

#### `zero-shot-classification-xx`/`zero-shot-classification-en`

Zero-shot text classification: classifies text into arbitrary labels at inference time, without task-specific training on those labels.
Use:

* `zero-shot-classification-xx`: for multi-lang zero-shot text classification. Text and labels can be in different languages (e.g., French text with English labels, or English text with Spanish labels).
* `zero-shot-classification-en`: for english only zero-shot text classification.

**Supported Languages for multi-lang**: Arabic, Chinese, Czech, Dutch, Estonian, Finnish, French, German, Hebrew, Hindi, Italian, Latvian, Lithuanian, Norwegian, Polish, Portuguese, Romanian, Spanish, Swedish, Ukrainian

**Parameters**

| Parameter             | Type                            | Required | Description                                                  |
| --------------------- | ------------------------------- | -------- | ------------------------------------------------------------ |
| `labels`              | string[]                        | Y        | Candidate labels to classify the text against                |
| `classification-type` | `single-label` \| `multi-label` | N        | `single-label` (default, softmax) or `multi-label` (sigmoid) |
| `prompt`              | string                          | N        | Optional task description prepended to the text              |
| `threshold`           | number (0-1)                    | N        | Score threshold used in `multi-label` mode (default `0.5`)   |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: zero-shot-classification-xx
>           params:
>             labels: ["refund", "technical support", "billing"]
>             classification-type: single-label
>           input: content # "I have a problem with my order"
>           output:
>             category: ${{ Object.keys($result.zeroshot)[0] }}
>             score: ${{ Object.values($result.zeroshot)[0] }}
> ```

**Output**

```json
{
  "zeroshot": {
    "billing": 0.8,
    "refund": 0.15,
    "technical support": 0.05
  }
}
```

**Output Data**

`zeroshot` object contains the labels and the scores sorted by score:

| Key         | Type   | Description           |
| ----------- | ------ | --------------------- |
| _`<label>`_ | number | The probability score |

#### `pii-detection-xx`

Find personally identifiable information in text and return the detected spans plus a masked copy of the text.

This task is capable of recognizing various types of personally identifiable information (PII), including but not limited to these entity types: `person`, `organization`, `phone number`, `address`, `passport number`, `email`, `credit card number`, `social security number`, `health insurance id number`, `date of birth`, `mobile phone number`, `bank account number`, `medication`, `cpf`, `driver's license number`, `tax identification number`, `medical condition`, `identity card number`, `national id number`, `ip address`, `email address`, `iban`, `credit card expiration date`, `username`, `health insurance number`, `registration number`, `student id number`, `insurance number`, `flight number`, `landline phone number`, `blood type`, `cvv`, `reservation number`, `digital signature`, `social media handle`, `license plate number`, `cnpj`, `postal code`, `serial number`, `vehicle registration number`, `credit card brand`, `fax number`, `visa number`, `insurance company`, `identity document number`, `transaction number`, `national health insurance number`, `cvc`, `birth certificate number`, `train ticket number` and `passport expiration date`.


**Parameters**

| Parameter   | Type     | Required | Description                                                                                                                                                                                                                                                  |
| ----------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `labels`    | string[] | N        | PII types to look for. Defaults to [`person`, `email`, `phone number`, `address`, `date of birth`, `iban`, `credit card number`, `social security number`, `passport number`, `identity card number`, `tax identification number`, `ip address`, `username`] |
| `threshold` | number   | N        | Model score threshold between `0` and `1` (default `0.5`)                                                                                                                                                                                                    |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: pii-detection-xx
>           input: content # "Jean Dupont — jean.dupont@example.com"
>           params:
>             labels:
>               - person
>               - email
>           output:
>             masked: ${{ $result.pii.masked }}
> ```

**Output**

```json
{
  "pii": {
    "entities": [
      { "label": "person", "text": "Jean Dupont", "start": 0, "end": 11, "score": 0.97 },
      { "label": "email", "text": "jean.dupont@example.com", "start": 14, "end": 37, "score": 0.99 }
    ],
    "masked": "[PERSON] — [EMAIL]"
  }
}
```

The `pii` object contains the following properties:

| Property   | Type   | Description                                                       |
| ---------- | ------ | ----------------------------------------------------------------- |
| `entities` | array  | The detected spans, sorted by position                            |
| `masked`   | string | The input text with every detected span replaced by `[TYPE_NAME]` |

Each item of `entities` contains `label`, `text`, `start`, `end` and `score`.

#### `entity-extraction-xx`

Extract entities with your own types using free text (`product`, `company`, `medication`, ...).

**Parameters**

| Parameter   | Type     | Required | Description                                               |
| ----------- | -------- | -------- | --------------------------------------------------------- |
| `labels`    | string[] | Y        | Entity types to look for                                  |
| `threshold` | number   | N        | Model score threshold between `0` and `1` (default `0.5`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: entity-extraction-xx
>           input: content # "J'achète un iPhone 15 chez Apple"
>           params:
>             labels:
>               - product
>               - company
>           output:
>             first: ${{ $result.entities[0].text }}
> ```

**Output**

```json
{
  "entities": [
    { "label": "product", "text": "iPhone 15", "start": 9, "end": 18, "score": 0.88 },
    { "label": "company", "text": "Apple", "start": 24, "end": 29, "score": 0.91 }
  ]
}
```

`entities` is an array, sorted by position, of `label`, `text`, `start`, `end` and `score`.

#### `structured-extraction-xx`

Fill a JSON template from free text with NuExtract (multilingual). Every leaf of the template is either extracted or left `null` when it is absent from the text.

**Parameters**

| Parameter    | Type             | Required | Description                                                             |
| ------------ | ---------------- | -------- | ----------------------------------------------------------------------- |
| `template`   | object \| string | Y        | The JSON template to fill, e.g. `{ "invoice_number": "", "total": "" }` |
| `examples`   | array            | N        | Few-shot examples, each `{ input: string, output: object }`             |
| `max-tokens` | number           | N        | Maximum number of generated tokens                                      |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: structured-extraction-xx
>           input: content # "Invoice 2024-118, total 1 240,50 EUR"
>           params:
>             template:
>               invoice_number: ""
>               total: ""
>           output:
>             invoice: ${{ $result.extraction.invoice_number }}
> ```

**Output**

```json
{
  "extraction": {
    "invoice_number": "2024-118",
    "total": "1240.50"
  }
}
```

`extraction` is the filled template, or `null` when nothing could be extracted.

#### `few-shot-classification-xx`

Classify text by its nearest labelled examples (multilingual embeddings + cosine similarity, no training). Every label is given a few example texts.

**Parameters**

| Parameter   | Type   | Required | Description                                                          |
| ----------- | ------ | -------- | -------------------------------------------------------------------- |
| `examples`  | object | Y        | Label → example texts, e.g. `{ "refund": ["I want my money back"] }` |
| `threshold` | number | N        | Below it the label is `null` (between `0` and `1`)                   |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: few-shot-classification-xx
>           input: content # "My order never arrived"
>           params:
>             examples:
>               shipping: ["Where is my parcel?", "The delivery is late"]
>               refund: ["I want my money back", "Please refund me"]
>           output:
>             category: ${{ $result.classification.label }}
> ```

**Output**

```json
{
  "classification": {
    "label": "shipping",
    "score": 0.71,
    "scores": { "shipping": 0.71, "refund": 0.34 }
  }
}
```

| Property | Type   | Description                                       |
| -------- | ------ | ------------------------------------------------- |
| `label`  | string | The best label, or `null` below `threshold`       |
| `score`  | number | Similarity with the closest example of that label |
| `scores` | object | Every label with its best similarity score        |

#### `address-parsing-xx`

Split a postal address into its components with libpostal (OpenStreetMap / OpenAddresses data, most countries and languages) and return its normalized form.

**Parameters**

| Parameter  | Type   | Required | Description                        |
| ---------- | ------ | -------- | ---------------------------------- |
| `language` | string | N        | LANG_ISO country code, e.g. `fr_FR` (split into language `fr` and country `FR` for the service) |

**Supported Languages:** Afrikaans (`af_ZA`), Amharic (`am_ET`), Aragonese (`an_ES`), Arabic (`ar_AR`), Assamese (`as_IN`), Avaric (`av_RU`), Azerbaijani (`az_AZ`), Bashkir (`ba_RU`), Belarusian (`be_BY`), Bulgarian (`bg_BG`), Bhojpuri (`bh_IN`), Bangla (`bn_IN`), Tibetan (`bo_CN`), Breton (`br_FR`), Bosnian (`bs_BA`), Catalan (`ca_ES`), Chechen (`ce_RU`), Corsican (`co_FR`), Czech (`cs_CZ`), Chuvash (`cv_RU`), Welsh (`cy_GB`), Danish (`da_DK`), German (`de_DE`), Divehi (`dv_MV`), Greek (`el_GR`), English (`en_EN`), Esperanto (`eo_XX`), Spanish (`es_ES`), Estonian (`et_EE`), Basque (`eu_ES`), Persian (`fa_IR`), Fula (`ff_SN`), Finnish (`fi_FI`), French (`fr_FR`), Western Frisian (`fy_NL`), Irish (`ga_IE`), Scottish Gaelic (`gd_GB`), Galician (`gl_ES`), Guarani (`gn_PY`), Gujarati (`gu_IN`), Manx (`gv_IM`), Hausa (`ha_NG`), Hebrew (`he_IL`), Hindi (`hi_IN`), Croatian (`hr_HR`), Haitian Creole (`ht_HT`), Hungarian (`hu_HU`), Armenian (`hy_AM`), Interlingua (`ia_XX`), Indonesian (`id_ID`), Interlingue (`ie_XX`), Igbo (`ig_NG`), Ido (`io_XX`), Icelandic (`is_IS`), Italian (`it_IT`), Japanese (`ja_JP`), Javanese (`jv_ID`), Georgian (`ka_GE`), Kazakh (`kk_KZ`), Khmer (`km_KH`), Kannada (`kn_IN`), Korean (`ko_KR`), Kurdish (`ku_TR`), Komi (`kv_RU`), Cornish (`kw_GB`), Kyrgyz (`ky_KG`), Latin (`la_VA`), Luxembourgish (`lb_LU`), Ganda (`lg_UG`), Limburgish (`li_NL`), Lingala (`ln_CD`), Lao (`lo_LA`), Lithuanian (`lt_LT`), Latvian (`lv_LV`), Malagasy (`mg_MG`), Macedonian (`mk_MK`), Malayalam (`ml_IN`), Mongolian (`mn_MN`), Marathi (`mr_IN`), Malay (`ms_MY`), Maltese (`mt_MT`), Burmese (`my_MM`), Nepali (`ne_NP`), Dutch (`nl_NL`), Norwegian Nynorsk (`nn_NO`), Norwegian (`no_NO`), Northern Sotho (`ns_ZA`), Occitan (`oc_FR`), Odia (`or_IN`), Ossetic (`os_RU`), Punjabi (`pa_IN`), Polish (`pl_PL`), Pashto (`ps_AF`), Portuguese (`pt_PT`), Quechua (`qu_PE`), Romansh (`rm_CH`), Romanian (`ro_RO`), Russian (`ru_RU`), Sanskrit (`sa_IN`), Sardinian (`sc_IT`), Sindhi (`sd_PK`), Serbo-Croatian (`sh_HR`), Sinhala (`si_LK`), Slovak (`sk_SK`), Slovenian (`sl_SI`), Somali (`so_SO`), Albanian (`sq_AL`), Serbian (`sr_RS`), Swati (`ss_SZ`), Sundanese (`su_ID`), Swedish (`sv_SE`), Swahili (`sw_KE`), Tamil (`ta_IN`), Telugu (`te_IN`), Tajik (`tg_TJ`), Thai (`th_TH`), Turkmen (`tk_TM`), Tagalog (`tl_XX`), Tswana (`tn_ZA`), Turkish (`tr_TR`), Tatar (`tt_RU`), Uyghur (`ug_CN`), Ukrainian (`uk_UA`), Urdu (`ur_PK`), Uzbek (`uz_UZ`), Vietnamese (`vi_VN`), Volap�k (`vo_XX`), Walloon (`wa_BE`), Wolof (`wo_SN`), Xhosa (`xh_ZA`), Yiddish (`yi_IL`), Yoruba (`yo_NG`), Chinese (`zh_CN`), Zulu (`zu_ZA`)

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: address-parsing-xx
>           input: content # "12 rue de la Paix, 75002 Paris"
>           params:
>             language: fr_FR
>           output:
>             city: ${{ $result.address.city }}
>             postcode: ${{ $result.address.postcode }}
> ```

**Output**

```json
{
  "address": {
    "house_number": "12",
    "road": "rue de la paix",
    "postcode": "75002",
    "city": "paris",
    "country": "france",
    "normalized": "12 rue de la paix 75002 paris france"
  }
}
```

`address` contains the libpostal components that were found (`house_number`, `road`, `unit`, `level`, `postcode`, `city`, `district`, `state`, `country`, ...) plus `normalized`, the normalized address. Components absent from the input are omitted; `null` is returned when nothing could be parsed.

#### `value-normalization-xx`

Turn a messy text value into a typed value: a date, an amount, a number or a quantity. Deterministic parsing (no model), so the same input always gives the same result.

**Parameters**

| Parameter    | Type   | Required | Description                                                                |
| ------------ | ------ | -------- | -------------------------------------------------------------------------- |
| `type`       | string | Y        | `date`, `amount`, `number` or `quantity`                                   |
| `lang`       | string | N        | LANG_ISO country code, e.g. `fr_FR` (converted to ISO 639-1 for the service) |
| `date-order` | string | N        | `DMY`, `MDY` or `YMD` — how to read an ambiguous date such as `03/04/2025` |
| `currency`   | string | N        | ISO 4217 default currency (3 letters), used when the text has no symbol    |
| `timezone`   | string | N        | IANA timezone used to resolve relative dates, e.g. `Europe/Paris`          |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: text
>           task: value-normalization-xx
>           input: content # "1 240,50 €"
>           params:
>             type: amount
>             lang: fr_FR
>           output:
>             amount: ${{ $result.value.value }}
>             currency: ${{ $result.value.currency }}
> ```

**Output**

```json
{
  "value": {
    "type": "amount",
    "value": 1240.5,
    "currency": "EUR",
    "text": "1 240,50 €"
  }
}
```

`value` is the typed value, or `null` when the input could not be parsed:

| Type       | Properties                                      |
| ---------- | ----------------------------------------------- |
| `date`     | `value` (ISO 8601), `text`                      |
| `amount`   | `value` (number), `currency` (ISO 4217), `text` |
| `number`   | `value` (number), `text`                        |
| `quantity` | `value` (number), `unit`, `text`                |

### `image` (Image Processing)

Analyze and process images using computer vision models.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a Base 64 string.
:::

**Tasks**:

| Task Name                   | Description                          |
| --------------------------- | ------------------------------------ |
| `image-classification`      | Classify images into categories      |
| `image-segmentation`        | Segment images into regions          |
| `image-to-text`             | Generate text descriptions of images |
| `object-detection`          | Detect objects in images             |
| `visual-question-answering` | Answer questions about images        |
| `zero-shot-classification`  | Classify images with your own labels |
| `barcode-reading`           | Read QR codes and barcodes           |
| `anonymization`             | Blur faces                           |

#### `image-classification`

Classify images into various categories.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-classification
>           input: image_data # Base64-encoded image
>           output:
>             objects: ${{ $result.objects }}
> ```

**Output**

```json
{
  "objects": [
    {
      "label": "reflex camera",
      "score": 0.2049
    },
    {
      "label": "notebook, notebook computer",
      "score": 0.1218
    }
  ]
}
```

`objects` is an array of objects with the following properties:

| Property | Type   | Description                        |
| -------- | ------ | ---------------------------------- |
| `label`  | string | The predicted object               |
| `score`  | number | Confidence score of the prediction |

#### `image-segmentation`

Perform semantic segmentation on images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-segmentation
>           input: image_data # Base64-encoded image
>           output:
>             masks: ${{ $result.masks }}
> ```

**Output**

```json
{
  "masks": [
    {
      "score": null,
      "label": "wall",
      "mask": "<base64>"
    },
    {
      "score": null,
      "label": "chair",
      "mask": "<base64>"
    }
  ],
  "model": "nvidia/segformer-b0-finetuned-ade-512-512"
}
```

`masks` is an array of objects with the following properties:

| Property | Type   | Description                                      |
| -------- | ------ | ------------------------------------------------ |
| `score`  | number | Confidence score (if available)                  |
| `label`  | string | The label of the segmented region                |
| `mask`   | string | Base64-encoded binary mask of the segmented area |

#### `image-to-text`

Generate text descriptions of images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: image-to-text
>           input: image_data # Base64-encoded image
>           output:
>             description: ${{ $result.result[0].generated_text }}
> ```

**Output**

```json
{
  "result": [
    {
      "generated_text": "a person is holding a laptop computer and a camera"
    }
  ]
}
```

`result` is an array of objects with the following properties:

| Property         | Type   | Description                    |
| ---------------- | ------ | ------------------------------ |
| `generated_text` | string | The generated text description |

#### `object-detection`

Detect and locate objects in images.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: object-detection
>           input: image_data # Base64-encoded image
>           output:
>             objects: ${{ $result.result }}
> ```

**Output**

```json
{
  "result": [
    {
      "score": 0.9759,
      "label": "person",
      "box": {
        "xmin": 849,
        "ymin": 298,
        "xmax": 1343,
        "ymax": 998
      }
    },
    {
      "score": 0.9997,
      "label": "laptop",
      "box": {
        "xmin": 312,
        "ymin": 118,
        "xmax": 1223,
        "ymax": 857
      }
    }
  ]
}
```

`result` is an array of detected objects with the following properties:

| Property | Type   | Description                                                             |
| -------- | ------ | ----------------------------------------------------------------------- |
| `score`  | number | Confidence score of the detection                                       |
| `label`  | string | The detected object category                                            |
| `box`    | object | Bounding box coordinates with `xmin`, `ymin`, `xmax`, `ymax` properties |

#### `visual-question-answering`

Answer questions about image content.

**Parameters**

| Parameter  | Type   | Required | Description                  |
| ---------- | ------ | -------- | ---------------------------- |
| `question` | string | Yes      | The question about the image |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       - run:
>           ai: image
>           task: visual-question-answering
>           params:
>             question: "How many people are in the image?"
>           input: image_data # Base64-encoded image
>           output:
>             answer: ${{ $result.result[0].answer }}
>             confidence: ${{ $result.result[0].score }}
> ```

**Output**

```json
{
  "result": [
    {
      "score": 0.5855,
      "answer": "4"
    },
    {
      "score": 0.4102,
      "answer": "3"
    }
  ]
}
```

`result` is an array of possible answers with the following properties:

| Property | Type   | Description                    |
| -------- | ------ | ------------------------------ |
| `answer` | string | The predicted answer           |
| `score`  | number | Confidence score of the answer |

#### `zero-shot-classification`

Classify an image with your own labels (multilingual SigLIP): the labels are free text in any language and no training is needed.

**Parameters**

| Parameter  | Type     | Required | Description                                                    |
| ---------- | -------- | -------- | -------------------------------------------------------------- |
| `labels`   | string[] | Y        | Candidate labels, e.g. `["a cat", "a dog", "a car"]`           |
| `template` | string   | N        | Hypothesis template containing `{}` (default `a photo of {}.`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: image
>           task: zero-shot-classification
>           input: image_data # Base64-encoded image
>           params:
>             labels: ["un chat", "un chien", "une voiture"]
>           output:
>             best: ${{ $result.zeroshot }}
> ```

**Output**

```json
{
  "zeroshot": {
    "un chien": 0.72,
    "un chat": 0.19,
    "une voiture": 0.09
  }
}
```

`zeroshot` contains every label with its score (best first), like the text zero-shot output.

#### `barcode-reading`

Read QR codes and 1D/2D barcodes (EAN/UPC, Code 128, Data Matrix, PDF417, Aztec, ...) from an image.

**Parameters**

| Parameter | Type     | Required | Description                                                                              |
| --------- | -------- | -------- | ---------------------------------------------------------------------------------------- |
| `formats` | string[] | N        | Limit the zxing-cpp formats to read, e.g. `["QRCode", "EAN13"]` (default: all supported) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: image
>           task: barcode-reading
>           input: image_data # Base64-encoded image
>           output:
>             first: ${{ $result.barcodes[0].text }}
> ```

**Output**

```json
{
  "barcodes": [
    {
      "format": "QRCode",
      "text": "https://metal.dev",
      "position": { "x": 120, "y": 84, "width": 210, "height": 210 }
    }
  ]
}
```

`barcodes` is an array, in reading order (top-to-bottom, then left-to-right), of the following properties:

| Property   | Type   | Description                                          |
| ---------- | ------ | ---------------------------------------------------- |
| `format`   | string | The barcode format, e.g. `QRCode` or `EAN13`         |
| `text`     | string | The decoded content                                  |
| `position` | object | `x`, `y`, `width`, `height` of the barcode in pixels |

#### `anonymization`

Detect the faces of an image and blur them, so the image can be shared without exposing people. Returns the anonymized image (Base64) and the faces that were found.

**Parameters**

| Parameter   | Type   | Required | Description                                                             |
| ----------- | ------ | -------- | ----------------------------------------------------------------------- |
| `method`    | string | N        | `blur` (default), `pixelate` or `fill`                                  |
| `threshold` | number | N        | Minimum face detection score between `0` and `1` (default `0.6`)        |
| `format`    | string | N        | `jpeg` or `png` (default: the input format when it is one, else `jpeg`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: image
>           task: anonymization
>           input: image_data # Base64-encoded image
>           params:
>             method: blur
>           output:
>             faces: ${{ $result.anonymization.faces }}
>             image: ${{ $result.anonymization.image }}
> ```

**Output**

```json
{
  "anonymization": {
    "image": "iVBORw0KGgoAAAANSUhEUg...",
    "faces": [
      { "score": 0.94, "box": { "xmin": 82, "ymin": 41, "xmax": 190, "ymax": 165 } }
    ]
  }
}
```

| Property | Type   | Description                          |
| -------- | ------ | ------------------------------------ |
| `image`  | string | The anonymized image, Base64-encoded |
| `faces`  | array  | The detected faces, best score first |

Each item of `faces` contains `score` and `box` (`xmin`, `ymin`, `xmax`, `ymax` in pixels).

### `audio` (Audio Processing)

Process and analyze audio data using machine learning models.

::: tip ℹ️ NOTE
In the plan, `run.input` is expected to be a Base 64 string.
:::

**Tasks**:

| Task Name                      | Description                     |
| ------------------------------ | ------------------------------- |
| `audio-classification`         | Classify audio clips by emotion |
| `automatic-speech-recognition` | Transcribe speech to text       |
| `speaker-diarization`          | Who spoke when, with transcript |

#### `audio-classification`

Classify audio clips by emotion.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: audio
>           task: audio-classification
>           input: audio_data # Base64-encoded audio
>           output:
>             happy: ${{ $result.emotion.happy ?? 0 }}
>             sad: ${{ $result.emotion.sad ?? 0 }}
>             neutral: ${{ $result.emotion.neutral ?? 0 }}
>             angry: ${{ $result.emotion.angry ?? 0 }}
> ```

**Output**

```json
{
  "emotion": {
    "neutral": 0.5449906587600708,
    "happy": 0.24226616322994232,
    "angry": 0.17592576146125793,
    "sad": 0.03681737929582596
  }
}
```

`emotion` object contains emotion probabilities:

| Property  | Type   | Description                     |
| --------- | ------ | ------------------------------- |
| `happy`   | number | Probability score for happiness |
| `sad`     | number | Probability score for sadness   |
| `neutral` | number | Probability score for neutral   |
| `angry`   | number | Probability score for anger     |

#### `automatic-speech-recognition`

Transcribe speech to text.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: audio
>           task: automatic-speech-recognition
>           input: audio_data # Base64-encoded audio
>           output:
>             transcription: ${{ $result.text }}
> ```

**Output**

```json
{
  "text": "Hello, how are you today?"
}
```

The output contains the transcribed text from the audio in a `text` property.

#### `speaker-diarization`

Answer "who spoke when, and what was said": the audio is transcribed with segment timestamps, a speaker embedding is computed for every segment and the segments are clustered, so consecutive segments of the same speaker are merged and speakers are named `SPEAKER_1`, `SPEAKER_2`, ...

**Parameters**

| Parameter      | Type   | Required | Description                                                  |
| -------------- | ------ | -------- | ------------------------------------------------------------ |
| `speakers`     | number | N        | The exact number of speakers, when it is known (1-20)        |
| `max-speakers` | number | N        | Upper bound when `speakers` is not given (1-20, default `8`) |
| `language`     | string | N        | ISO 639-1 language of the audio (default: detected)          |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: audio
>           task: speaker-diarization
>           input: audio_data # Base64-encoded audio
>           params:
>             speakers: 2
>           output:
>             segments: ${{ $result.diarization.segments }}
>             speakers: ${{ $result.diarization.speakers }}
> ```

**Output**

```json
{
  "diarization": {
    "segments": [
      { "speaker": "SPEAKER_1", "start": 0.0, "end": 3.42, "text": "Hello, can you hear me?" },
      { "speaker": "SPEAKER_2", "start": 3.78, "end": 6.15, "text": "Yes, perfectly." }
    ],
    "speakers": 2,
    "language": "en"
  }
}
```

| Property   | Type   | Description                                 |
| ---------- | ------ | ------------------------------------------- |
| `segments` | array  | The merged segments, in chronological order |
| `speakers` | number | The number of speakers found                |
| `language` | string | ISO 639-1 language of the transcription     |

Each item of `segments` contains `speaker`, `start` and `end` (seconds) and `text`.

### `document` (Document Processing)

Parse PDFs and scanned pages into text, tables and structured content with Docling (layout analysis, reading order, tables, OCR for scanned pages), fully offline.

::: tip ℹ️ NOTE
In the plan, `run.input` is the **Base64 of a PDF, PNG, JPEG or TIFF file**. One document is processed per request.
:::

**Tasks**:

| Task Name          | Description                                |
| ------------------ | ------------------------------------------ |
| `parsing`          | PDF / image → Markdown, text, HTML or JSON |
| `table-extraction` | PDF / image → tables as rows               |

#### `parsing`

Convert a document into Markdown, plain text, HTML or Docling JSON, keeping the reading order.

**Parameters**

| Parameter   | Type    | Required | Description                                         |
| ----------- | ------- | -------- | --------------------------------------------------- |
| `format`    | string  | N        | `markdown` (default), `text`, `html` or `json`      |
| `ocr`       | boolean | N        | OCR the scanned pages and pictures (default `true`) |
| `max-pages` | number  | N        | Only process the first `max-pages` pages            |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: document
>           task: parsing
>           input: file_data # Base64-encoded PDF
>           params:
>             format: markdown
>           output:
>             text: ${{ $result.document.content }}
>             pages: ${{ $result.document.pages }}
> ```

**Output**

```json
{
  "document": {
    "content": "# Invoice\n\n| Item | Total |\n| --- | --- |\n| Licence | 120.00 |",
    "pages": 2,
    "tables": [
      {
        "page": 1,
        "columns": ["Item", "Total"],
        "rows": [{ "Item": "Licence", "Total": "120.00" }]
      }
    ]
  }
}
```

| Property  | Type   | Description                                              |
| --------- | ------ | -------------------------------------------------------- |
| `content` | string | The document in the requested `format`                   |
| `pages`   | number | The number of pages processed                            |
| `tables`  | array  | The tables found, each with `page`, `columns` and `rows` |

#### `table-extraction`

Extract the tables of a document as rows, without converting the rest of the document.

**Parameters**

| Parameter   | Type    | Required | Description                              |
| ----------- | ------- | -------- | ---------------------------------------- |
| `ocr`       | boolean | N        | OCR the scanned pages (default `true`)   |
| `max-pages` | number  | N        | Only process the first `max-pages` pages |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: document
>           task: table-extraction
>           input: file_data # Base64-encoded PDF
>           output:
>             tables: ${{ $result.tables }}
> ```

**Output**

```json
{
  "tables": [
    {
      "page": 1,
      "columns": ["Product", "Quantity", "Price"],
      "rows": [{ "Product": "Licence", "Quantity": "1", "Price": "120.00" }]
    }
  ]
}
```

`tables` is an array of `page` (number), `columns` (string[]) and `rows` (one object per row, keyed by column).

### `data` (Data Processing)

Numeric and tabular tasks. The `run` step sends one `input` per row: a value, a feature vector or a series.

::: tip ℹ️ NOTE
`anomaly-detection` and `column-type-detection` are **table-level**: the result of a row depends on the others, so they receive every row of the step in one request and do not support `scope: row`.
:::

**Tasks**:

| Task Name               | Description                                               |
| ----------------------- | --------------------------------------------------------- |
| `anomaly-detection`     | Flag the outlier rows of a column (table-level)           |
| `forecasting`           | Forecast each row's time series                           |
| `column-type-detection` | Semantic type of a column and of each value (table-level) |

#### `anomaly-detection`

Flag the anomalous values of a column with an Isolation Forest (a robust z-score is used when there are too few rows).

**Parameters**

| Parameter       | Type             | Required | Description                                                                                        |
| --------------- | ---------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `contamination` | number \| `auto` | N        | Expected share of outliers, above `0` and up to `0.5` (default `auto`, i.e. `0.5` score threshold) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: data
>           task: anomaly-detection
>           input: amount
>           params:
>             contamination: auto
>           output:
>             outlier: ${{ $result.anomaly.outlier }}
>             score: ${{ $result.anomaly.score }}
> ```

**Output**

```json
{
  "anomaly": {
    "score": 0.68,
    "outlier": true
  }
}
```

`anomaly` is `null` for an empty value, otherwise `score` (higher = more anomalous) and `outlier` (boolean).

#### `forecasting`

Forecast the future points of a time series with Amazon Chronos-2 (zero-shot).

**Parameters**

| Parameter   | Type     | Required | Description                                                               |
| ----------- | -------- | -------- | ------------------------------------------------------------------------- |
| `horizon`   | number   | Y        | Number of future points to forecast (1-366)                               |
| `quantiles` | number[] | N        | Quantiles to return, each between `0` and `1` (default `[0.1, 0.5, 0.9]`) |

`input` is one series per row: an array of numbers, a JSON array string (`"[1, 2, 3]"`) or a delimited string (`"1;2;3"`). Missing points are `null`. A series needs at least 3 non-null points.

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: data
>           task: forecasting
>           input: monthly_sales
>           params:
>             horizon: 3
>           output:
>             next: ${{ $result.forecast.values }}
> ```

**Output**

```json
{
  "forecast": {
    "values": [1240.5, 1298.1, 1310.4],
    "quantiles": {
      "0.1": [1180.2, 1201.9, 1198.4],
      "0.5": [1240.5, 1298.1, 1310.4],
      "0.9": [1301.8, 1390.4, 1421.7]
    }
  }
}
```

| Property    | Type     | Description                                 |
| ----------- | -------- | ------------------------------------------- |
| `values`    | number[] | The median forecast, `horizon` points       |
| `quantiles` | object   | Every requested quantile → `horizon` points |

#### `column-type-detection`

Detect the semantic type of a column and of each of its values: deterministic checks (boolean, uuid, email, url, ip, iban, credit card, date, time, phone, integer, float), then a zero-shot model for short text values (person, organization, city, country, address, plus your own labels).

**Parameters**

| Parameter | Type     | Required | Description                                                         |
| --------- | -------- | -------- | ------------------------------------------------------------------- |
| `labels`  | string[] | N        | Extra semantic types to look for, e.g. `["product", "company"]`     |
| `sample`  | number   | N        | Number of distinct values sent to the model (1-5000, default `200`) |

**Example:**

> ```yaml
> plans:
>   my-plan:
>     steps:
>       ...
>       - run:
>           ai: data
>           task: column-type-detection
>           input: city_name
>           output:
>             column_type: ${{ $result.column.type }}
>             value_type: ${{ $result.value.type }}
> ```

**Output**

```json
{
  "column": {
    "type": "city",
    "score": 0.91,
    "coverage": 0.97
  },
  "value": {
    "type": "city",
    "score": 0.93
  }
}
```

| Property | Type   | Description                                                  |
| -------- | ------ | ------------------------------------------------------------ |
| `column` | object | The type of the whole column: `type`, `score` and `coverage` |
| `value`  | object | The type of this row's value: `type` and `score`             |

`column` is the same for every row of the step; `coverage` is the share of non-empty values of that type.
