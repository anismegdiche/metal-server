//
//
//

import { Logger } from "@metal/logger"
import { isObject, merge, omitBy } from "lodash-es"
//
import { Assert } from "../../../utils/Assert"
import { LangUtils } from "../../../utils/LangUtils"
import { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { absAiEngine } from "../base/absAiEngine"
import type { IAiEngine } from "../base/IAiEngine"
import { LANG_ISO } from "../consts/LANG"
import {
	TEXT_KEYWORD_EXTRACTION,
	TEXT_KEYWORD_EXTRACTION_ISO,
	TEXT_LANGUAGE_DETECTION,
	TEXT_LANGUAGE_DETECTION_ISO,
	TEXT_TASK,
	TEXT_TRANSLATION,
	TEXT_TRANSLATION_ISO,
} from "../consts/TEXT"
import {
	TextAddressParsingDockerService,
	TextEmbeddingDockerService,
	TextEmotionDetectionDockerService,
	TextEntityExtractionDockerService,
	TextFewShotClassificationDockerService,
	TextKeywordExtractionDockerService,
	TextLanguageDetectionDockerService,
	TextPiiDetectionDockerService,
	TextQuestionAnsweringDockerService,
	TextSentimentAnalysisDockerService,
	TextSimilarityDockerService,
	TextStructuredExtractionDockerService,
	TextSummarizationDockerService,
	TextTokenClassificationDockerService,
	TextToxicityDetectionDockerService,
	TextTranslationDockerService,
	TextValueNormalizationDockerService,
	TextZeroShotClassificationENDockerService,
	TextZeroShotClassificationXXDockerService,
} from "../docker-services/TextDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_text_address_parsing_Params,
	U__plans_plan_run_ai_text_embedding_Params,
	U__plans_plan_run_ai_text_emotion_detection_Params,
	U__plans_plan_run_ai_text_entity_extraction_Params,
	U__plans_plan_run_ai_text_few_shot_classification_Params,
	U__plans_plan_run_ai_text_keyword_extraction_Params,
	U__plans_plan_run_ai_text_ner_Params,
	U__plans_plan_run_ai_text_Params,
	U__plans_plan_run_ai_text_pii_detection_Params,
	U__plans_plan_run_ai_text_question_answering_Params,
	U__plans_plan_run_ai_text_sentiment_analysis_Params,
	U__plans_plan_run_ai_text_similarity_Params,
	U__plans_plan_run_ai_text_structured_extraction_Params,
	U__plans_plan_run_ai_text_summarization_Params,
	U__plans_plan_run_ai_text_toxicity_detection_Params,
	U__plans_plan_run_ai_text_translation_Params,
	U__plans_plan_run_ai_text_value_normalization_Params,
	U__plans_plan_run_ai_text_zero_shot_classification_Params,
} from "../types/U__plans_plan_run_ai_text_Params"

type TTextListTask = {
	/** service params from the step params (undefined keys are dropped) */
	params: (params: any) => Record<string, unknown>
	/** step result of one input from its service result item */
	output: (item: any) => TAiOutput
}

/**
 * Tasks whose service takes a string or a list of strings and returns one result per input:
 * a single row and a batch of rows go through the same mapping.
 */
const TEXT_LIST_TASKS: Partial<Record<TEXT_TASK, TTextListTask>> = {
	[TEXT_TASK.PII_DETECTION]: {
		params: (p: U__plans_plan_run_ai_text_pii_detection_Params["params"]) => ({
			labels: p?.labels,
			threshold: p?.threshold,
		}),
		output: (item) => ({ pii: { entities: item?.entities ?? [], masked: item?.masked ?? null } }),
	},
	[TEXT_TASK.ENTITY_EXTRACTION]: {
		params: (p: U__plans_plan_run_ai_text_entity_extraction_Params["params"]) => ({
			labels: p?.labels,
			threshold: p?.threshold,
		}),
		output: (item) => ({ entities: item ?? [] }),
	},
	[TEXT_TASK.STRUCTURED_EXTRACTION]: {
		params: (p: U__plans_plan_run_ai_text_structured_extraction_Params["params"]) => ({
			template: p?.template,
			examples: p?.examples,
			max_new_tokens: p?.["max-tokens"],
		}),
		output: (item) => ({ extraction: item ?? null }),
	},
	[TEXT_TASK.EMBEDDING]: {
		params: (p: U__plans_plan_run_ai_text_embedding_Params["params"]) => ({ normalize: p?.normalize }),
		output: (item) => ({ embedding: item }),
	},
	[TEXT_TASK.FEW_SHOT_CLASSIFICATION]: {
		params: (p: U__plans_plan_run_ai_text_few_shot_classification_Params["params"]) => ({
			examples: p?.examples,
			threshold: p?.threshold,
		}),
		output: (item) => ({ classification: item }),
	},
	[TEXT_TASK.ADDRESS_PARSING]: {
		params: (p: U__plans_plan_run_ai_text_address_parsing_Params["params"]) => ({
			language: p?.language,
			country: p?.country,
		}),
		output: (item) => ({ address: item ?? null }),
	},
	[TEXT_TASK.VALUE_NORMALIZATION]: {
		params: (p: U__plans_plan_run_ai_text_value_normalization_Params["params"]) => ({
			type: p?.type,
			lang: p?.lang,
			date_order: p?.["date-order"],
			currency: p?.currency,
			timezone: p?.timezone,
		}),
		output: (item) => ({ value: item ?? null }),
	},
}

//
export class Text extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.TEXT

	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}

	DEFAULT: U__plans_plan_run_ai_text_Params = {
		task: TEXT_TASK.TRANSLATION,
		params: {
			source: LANG_ISO.en_XX,
			target: LANG_ISO.fr_XX,
		},
	}

	@Logger.LogFunction()
	async Prepare() {
		this.AiDockerService = {
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.EMOTION_DETECTION}`]: TextEmotionDetectionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.KEYWORD_EXTRACTION}`]: TextKeywordExtractionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.LANGUAGE_DETECTION}`]: TextLanguageDetectionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.NER}`]: TextTokenClassificationDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.QUESTION_ANSWERING}`]: TextQuestionAnsweringDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.SIMILARITY}`]: TextSimilarityDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.SENTIMENT_ANALYSIS}`]: TextSentimentAnalysisDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.SUMMARIZATION}`]: TextSummarizationDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.TOXICITY_DETECTION}`]: TextToxicityDetectionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.TRANSLATION}`]: TextTranslationDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.ZERO_SHOT_CLASSIFICATION_XX}`]: TextZeroShotClassificationXXDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN}`]: TextZeroShotClassificationENDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.PII_DETECTION}`]: TextPiiDetectionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.ENTITY_EXTRACTION}`]: TextEntityExtractionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.STRUCTURED_EXTRACTION}`]: TextStructuredExtractionDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.EMBEDDING}`]: TextEmbeddingDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.FEW_SHOT_CLASSIFICATION}`]: TextFewShotClassificationDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.ADDRESS_PARSING}`]: TextAddressParsingDockerService,
			[`${AI_ENGINE.TEXT}-${TEXT_TASK.VALUE_NORMALIZATION}`]: TextValueNormalizationDockerService,
		}

		this.RunTask = {
			[TEXT_TASK.EMOTION_DETECTION]: async (args: TAiArguments) => await this.EmotionDetection(args),
			[TEXT_TASK.KEYWORD_EXTRACTION]: async (args: TAiArguments) => await this.KeywordExtraction(args),
			[TEXT_TASK.LANGUAGE_DETECTION]: async (args: TAiArguments) => await this.LanguageDetection(args),
			[TEXT_TASK.QUESTION_ANSWERING]: async (args: TAiArguments) => await this.QuestionAnswering(args),
			[TEXT_TASK.SIMILARITY]: async (args: TAiArguments) => await this.Similarity(args),
			[TEXT_TASK.SENTIMENT_ANALYSIS]: async (args: TAiArguments) => await this.SentimentAnalysis(args),
			[TEXT_TASK.SUMMARIZATION]: async (args: TAiArguments) => await this.Summarization(args),
			[TEXT_TASK.NER]: async (args: TAiArguments) => await this.Ner(args),
			[TEXT_TASK.TOXICITY_DETECTION]: async (args: TAiArguments) => await this.ToxicityDetection(args),
			[TEXT_TASK.TRANSLATION]: async (args: TAiArguments) => await this.Translation(args),
			[TEXT_TASK.ZERO_SHOT_CLASSIFICATION_XX]: async (args: TAiArguments) => await this.ZeroShotClassification(args),
			[TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN]: async (args: TAiArguments) => await this.ZeroShotClassification(args),
		}
		for (const task of Object.keys(TEXT_LIST_TASKS) as TEXT_TASK[]) {
			this.RunTask[task] = async (args: TAiArguments) => (await this.RunListTask(task, [args]))[0] ?? null
		}
	}

	@Logger.LogFunction()
	async Init(aiName: string, aiConfig: T__ai_engines_ai_engine): Promise<void> {
		await super.Init(aiName, aiConfig)
		await this.Prepare()
		await AiDocker.StartService({
			InstanceName: aiName,
			...(this.AiDockerService[this.InstanceName] as TAiDockerService),
		})

		Logger.Debug(`${Logger.Out} Successfully initialized Text instance '${this.InstanceName}'`)
	}

	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const _args: U__plans_plan_run_ai_text_Params = merge(this.DEFAULT, args)
		const { task } = _args

		Assert.Condition(Object.values(TEXT_TASK).includes(task as TEXT_TASK), `Invalid text task: ${task}`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		if (argsList.length === 0) return []
		await this.WaitHealthy()
		const task = (merge(this.DEFAULT, argsList[0]) as U__plans_plan_run_ai_text_Params).task
		Assert.Condition(Object.values(TEXT_TASK).includes(task as TEXT_TASK), `Invalid text task: ${task}`)
		if (TEXT_LIST_TASKS[task as TEXT_TASK]) return this.RunListTask(task as TEXT_TASK, argsList)
		const batchable = new Set<TEXT_TASK>([
			TEXT_TASK.SENTIMENT_ANALYSIS,
			TEXT_TASK.EMOTION_DETECTION,
			TEXT_TASK.TOXICITY_DETECTION,
			TEXT_TASK.TRANSLATION,
			TEXT_TASK.LANGUAGE_DETECTION,
		])
		if (!batchable.has(task as TEXT_TASK)) {
			const out: TAiOutput[] = []
			for (const a of argsList) out.push(await this.Run(a))
			return out
		}
		const inputs = argsList.map((a) => {
			if (Array.isArray(a.data)) throw new Error("Text RunBatch expects string inputs")
			return a.data as string
		})
		if (task === TEXT_TASK.TRANSLATION) {
			const first = merge(this.DEFAULT, argsList[0]) as U__plans_plan_run_ai_text_translation_Params
			const p = first.params
			Assert.Var(p, "params required")
			const _params = {
				src_lang: LangUtils.Convert(p.source, TEXT_TRANSLATION_ISO, TEXT_TRANSLATION),
				tgt_lang: LangUtils.Convert(p.target, TEXT_TRANSLATION_ISO, TEXT_TRANSLATION),
			}
			const res = await this._postData(inputs, _params)
			const list = res.data?.result as Array<{ translation_text: string }>
			if (!Array.isArray(list) || list.length !== inputs.length) {
				throw new Error(`Translation batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
			}
			return list.map((r, i) => ({
				translation: {
					text: r.translation_text,
					source: p.source,
					target: p.target,
				},
			}))
		}
		if (task === TEXT_TASK.SENTIMENT_ANALYSIS) {
			const params = (merge(this.DEFAULT, argsList[0]) as U__plans_plan_run_ai_text_sentiment_analysis_Params).params
			const _params = { top_k: params?.top ?? null }
			const res = await this._postData(inputs, _params)
			const list = res.data?.result as Array<{ label: string; score: number }>
			if (!Array.isArray(list) || list.length !== inputs.length) {
				throw new Error(`Sentiment batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
			}
			return list.map((r) => ({ sentiment: { label: r.label.toLowerCase(), score: Math.max(0, r.score) } }))
		}
		if (task === TEXT_TASK.EMOTION_DETECTION) {
			const params = (merge(this.DEFAULT, argsList[0]) as U__plans_plan_run_ai_text_emotion_detection_Params).params
			const _params = { top_k: params?.top ?? null }
			const res = await this._postData(inputs, _params)
			const list = res.data?.result as any[]
			if (!Array.isArray(list) || list.length !== inputs.length) {
				throw new Error(`Emotion batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
			}
			const DEFAULT_EMO = { joy: 0, surprise: 0, neutral: 0, anger: 0, sadness: 0, fear: 0, disgust: 0 }
			return list.map((row: any) => {
				let emotion: any = {}
				if (!Array.isArray(row)) {
					emotion = { [row.label]: Number.parseFloat(row.score) }
				} else {
					emotion = row.reduce((acc: any, item: any) => {
						acc[item.label] = Number.parseFloat(item.score)
						return acc
					}, {})
				}
				return { emotion: merge({ ...DEFAULT_EMO }, emotion) }
			})
		}
		if (task === TEXT_TASK.TOXICITY_DETECTION) {
			const params = (merge(this.DEFAULT, argsList[0]) as U__plans_plan_run_ai_text_toxicity_detection_Params).params
			const _params = { top_k: params?.top ?? null }
			const res = await this._postData(inputs, _params)
			const list = res.data?.result as Array<Array<{ label: string; score: number }>>
			if (!Array.isArray(list) || list.length !== inputs.length) {
				throw new Error(`Toxicity batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
			}
			return list.map((row) => ({
				toxicity: row.reduce((acc: any, item: any) => {
					acc[item.label] = Number.parseFloat(item.score)
					return acc
				}, {}),
			}))
		}
		// LANGUAGE_DETECTION
		const res = await this._postData(inputs)
		const list = res.data?.result as Array<{ label: string; score: number }>
		if (!Array.isArray(list) || list.length !== inputs.length) {
			throw new Error(`Language detection batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
		}
		return list.map((r) => ({
			language: {
				code: LangUtils.Convert(r.label, TEXT_LANGUAGE_DETECTION, TEXT_LANGUAGE_DETECTION_ISO),
				score: Math.max(0, Number.parseFloat(String(r.score))),
			},
		}))
	}

	/** Runs a TEXT_LIST_TASKS task: one request for all inputs (they share the params of the first one) */
	async RunListTask(task: TEXT_TASK, argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const spec = TEXT_LIST_TASKS[task]
		if (!spec) throw new Error(`${task} is not a list task`)
		const inputs = argsList.map((a) => {
			Assert.Var(a.data, "data is required")
			return Array.isArray(a.data) ? a.data.join(" ") : String(a.data)
		})
		const { params } = argsList[0] as TAiArguments & { params?: unknown }
		const _params = omitBy(spec.params(params), (v) => v === undefined || v === null)

		const response = await this._postData(inputs, _params)
		const list = response.data?.result
		if (!Array.isArray(list) || list.length !== inputs.length) {
			throw new Error(`${task} batch length mismatch: expected ${inputs.length}, got ${list?.length}`)
		}
		return list.map((item) => spec.output(item))
	}

	@Logger.LogFunction(true)
	async EmotionDetection(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_emotion_detection_Params

		const _params = {
			top_k: params?.top ?? null,
		}

		Assert.Var(data, "data is required")

		const DEFAULT = {
			joy: 0,
			surprise: 0,
			neutral: 0,
			anger: 0,
			sadness: 0,
			fear: 0,
			disgust: 0,
		}

		return this._postData(data, _params).then((response) => {
			const result = response.data.result[0]
			Assert.Var(isObject(result), "result is not an object")

			let emotion: any = {}

			if (!Array.isArray(result)) {
				emotion = {
					[result.label]: Number.parseFloat(result.score),
				}
			} else {
				emotion = result.reduce((acc: any, item: any) => {
					acc[item.label] = Number.parseFloat(item.score)
					return acc
				}, {})
			}

			return {
				emotion: merge(DEFAULT, emotion),
			}
		})
	}

	@Logger.LogFunction(true)
	async KeywordExtraction(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_keyword_extraction_Params

		Assert.Var(data, "data is required")

		// null lets the service apply its defaults (5 keywords, per-text language detection)
		const _params = {
			top_k: params?.top ?? null,
			lang: LangUtils.Convert(params?.lang, TEXT_KEYWORD_EXTRACTION_ISO, TEXT_KEYWORD_EXTRACTION) ?? null,
		}

		return this._postData(data, _params).then((response) => {
			const keywords = response.data.result[0]
			return {
				keywords,
			}
		})
	}

	@Logger.LogFunction(true)
	async LanguageDetection(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args

		Assert.Var(data, "data is required")

		return this._postData(data).then((response) => {
			const result = response.data.result[0]

			const language = {
				code: LangUtils.Convert(result.label, TEXT_LANGUAGE_DETECTION, TEXT_LANGUAGE_DETECTION_ISO),
				score: Math.max(0, Number.parseFloat(result.score)),
			}

			return { language }
		})
	}

	@Logger.LogFunction(true)
	async QuestionAnswering(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_question_answering_Params

		Assert.Var(data, "data is required")
		Assert.Var(params, "params is required")
		Assert.Var(params.question, "params.question is required")
		Assert.Var<string>(data, typeof data === "string", "data must be the text context holding the answer")

		const _params = {
			question: params.question,
			...(params["min-score"] === undefined ? {} : { "min-score": params["min-score"] }),
		}

		return this._postData(data, _params).then((response) => {
			const result = Assert.Get<Record<string, unknown>>(
				Array.isArray(response.data?.result) ? response.data.result[0] : response.data?.result,
				"Question answering returned no result",
			)
			if (result.error) throw new Error(`Question answering failed: ${result.error}`)

			// an older image answers with `answer` only; fall back so a partial upgrade keeps working
			const text = String(result.text ?? result.answer ?? "")

			const answer = {
				text,
				score: Math.max(0, Number.parseFloat(String(result.score ?? 0))),
				start: Number.parseInt(String(result.start ?? 0), 10) || 0,
				end: Number.parseInt(String(result.end ?? 0), 10) || 0,
				found: typeof result.found === "boolean" ? result.found : text.length > 0,
			}

			return {
				answer,
			}
		})
	}

	@Logger.LogFunction(true)
	async Similarity(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_similarity_Params

		Assert.Var(data, "data is required")
		Assert.Var(params, "params is required")
		Assert.Var(params.sentences, "params.sentences is required")

		const _data = {
			source_sentence: data,
			sentences: params.sentences,
		}
		const { threshold } = params

		return this._postData(_data).then((response) => {
			// best first; `match` only when a threshold is set (paraphrase detection)
			const similarity = response.data.result.map((item: any) => {
				const score = Math.max(0, item.similarity)
				return {
					sentence: item.sentence2,
					score,
					rank: Number.parseInt(item.rank, 10),
					...(threshold === undefined ? {} : { match: score >= threshold }),
				}
			})

			return {
				similarity,
			}
		})
	}

	@Logger.LogFunction(true)
	async SentimentAnalysis(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_sentiment_analysis_Params

		Assert.Var(data, "data is required")

		const _params = {
			top_k: params?.top ?? null,
		}

		return this._postData(data, _params).then((response) => {
			const result = response.data.result[0]

			const sentiment = {
				label: result.label.toLowerCase(),
				score: Math.max(0, result.score),
			}

			return {
				sentiment,
			}
		})
	}

	@Logger.LogFunction(true)
	async Summarization(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_summarization_Params

		Assert.Var(data, "data is required")
		Assert.Var(params, "params is required")
		Assert.Var(params["max-length"], "max-length is required")
		Assert.Var(params["min-length"], "min-length is required")

		return this._postData(data, params).then((response) => {
			const result = response.data.result[0]

			const summary = {
				text: result.summary_text,
			}

			return {
				summary,
			}
		})
	}

	@Logger.LogFunction(true)
	async Ner(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_ner_Params

		const DEFAULT = {
			grouped: true,
		}

		Assert.Var(data, "data is required")

		const _params = merge(DEFAULT, params)

		return this._postData(data, _params).then((response) => {
			const result = response.data.result[0]

			const entities = result.reduce((acc: any, item: any) => {
				acc.push({
					group: item.entity_group,
					score: item.score,
					word: item.word,
					start: item.start,
					end: item.end,
				})
				return acc
			}, [])

			return {
				entities,
			}
		})
	}

	@Logger.LogFunction(true)
	async ToxicityDetection(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_toxicity_detection_Params

		Assert.Var(data, "data is required")

		const _params = {
			top_k: params?.top ?? null,
		}

		return this._postData(data, _params).then((response) => {
			const result = response.data.result[0]

			const toxicity = result.reduce((acc: any, item: any) => {
				acc[item.label] = Number.parseFloat(item.score)
				return acc
			}, {})

			return {
				toxicity,
			}
		})
	}

	@Logger.LogFunction(true)
	async Translation(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_translation_Params

		const DEFAULT = {
			src_lang: TEXT_TRANSLATION.en_XX,
			tgt_lang: TEXT_TRANSLATION.fr_XX,
		}

		Assert.Var(data, "data is required")
		Assert.Var(params, "params is required")
		Assert.Var(params.source, "source is required")
		Assert.Var(params.target, "target is required")

		const _params = merge(DEFAULT, {
			src_lang: LangUtils.Convert(params.source, TEXT_TRANSLATION_ISO, TEXT_TRANSLATION),
			tgt_lang: LangUtils.Convert(params.target, TEXT_TRANSLATION_ISO, TEXT_TRANSLATION),
		})

		return this._postData(data, _params).then((response) => {
			const result = response.data.result[0]

			const translation = {
				text: result.translation_text,
				source: params.source,
				target: params.target,
			}

			return {
				translation,
			}
		})
	}

	@Logger.LogFunction(true)
	async ZeroShotClassification(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_text_zero_shot_classification_Params

		Assert.Var(data, "data is required")
		Assert.Var(params, "params is required")
		Assert.Var(params.labels, "labels is required")

		const _apiParams: {
			candidate_labels: string[]
			prompt?: string
			threshold?: number
			classification_type?: "single-label" | "multi-label"
		} = {
			candidate_labels: params.labels,
		}
		if (params.prompt !== undefined) _apiParams.prompt = params.prompt
		if (params.threshold !== undefined) _apiParams.threshold = params.threshold
		if (params["classification-type"] !== undefined) _apiParams.classification_type = params["classification-type"]

		return this._postData(data, _apiParams).then((response) => {
			const result = response.data.result[0]

			const zeroshot = Object.fromEntries(result.labels.map((label: string, i: number) => [label, result.scores[i]]))

			return {
				zeroshot,
			}
		})
	}
}
