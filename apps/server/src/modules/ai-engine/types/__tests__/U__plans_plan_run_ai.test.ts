import { describe, expect, expectTypeOf, it } from "vitest"
import type { ZodTypeAny } from "zod"
import { z_U__plans_plan_run_Params } from "../../../plan/types/U__plans_params"
import { AI_ENGINE } from "../../@consts"
import { AUDIO_TASK } from "../../consts/AUDIO"
import { DATA_TASK } from "../../consts/DATA"
import { DOCUMENT_TASK } from "../../consts/DOCUMENT"
import { IMAGE_TASK } from "../../consts/IMAGE"
import { LANG_ISO } from "../../consts/LANG"
import { OCR_LANG_ISO, OCR_TASK } from "../../consts/OCR"
import { TEXT_TASK } from "../../consts/TEXT"
import {
	type U__plans_plan_run_ai_audio_audio_classification_Params,
	type U__plans_plan_run_ai_audio_Params,
	z_U__plans_plan_run_ai_audio_automatic_speech_recognition_Params,
	z_U__plans_plan_run_ai_audio_Params,
} from "../U__plans_plan_run_ai_audio_Params"
import {
	type U__plans_plan_run_ai_image_image_to_text_Params,
	type U__plans_plan_run_ai_image_visual_question_answering_Params,
	z_U__plans_plan_run_ai_image_Params,
	z_U__plans_plan_run_ai_image_visual_question_answering_Params,
} from "../U__plans_plan_run_ai_image_Params"
import {
	type U__plans_plan_run_ai_ocr_Params,
	z_U__plans_plan_run_ai_ocr_Params,
} from "../U__plans_plan_run_ai_ocr_Params"
import { type U__plans_plan_run_ai_Params, z_U__plans_plan_run_ai_Params } from "../U__plans_plan_run_ai_Params"
import {
	type U__plans_plan_run_ai_text_language_detection_Params,
	type U__plans_plan_run_ai_text_translation_Params,
	z_U__plans_plan_run_ai_text_keyword_extraction_Params,
	z_U__plans_plan_run_ai_text_language_detection_Params,
	z_U__plans_plan_run_ai_text_Params,
	z_U__plans_plan_run_ai_text_translation_Params,
} from "../U__plans_plan_run_ai_text_Params"

/**
 * Tasks whose `params` is `z.undefined()` must remain valid both when the key is
 * omitted entirely (the common YAML case) and when it is explicitly `undefined`.
 */
const NO_PARAM_TASKS: { schema: ZodTypeAny; task: string }[] = [
	{ schema: z_U__plans_plan_run_ai_image_Params, task: IMAGE_TASK.IMAGE_CLASSIFICATION },
	{ schema: z_U__plans_plan_run_ai_image_Params, task: IMAGE_TASK.IMAGE_SEGMENTATION },
	{ schema: z_U__plans_plan_run_ai_image_Params, task: IMAGE_TASK.OBJECT_DETECTION },
	{ schema: z_U__plans_plan_run_ai_image_Params, task: IMAGE_TASK.IMAGE_TO_TEXT },
	{ schema: z_U__plans_plan_run_ai_audio_Params, task: AUDIO_TASK.AUDIO_CLASSIFICATION },
	{ schema: z_U__plans_plan_run_ai_audio_Params, task: AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION },
	{ schema: z_U__plans_plan_run_ai_text_Params, task: TEXT_TASK.KEYWORD_EXTRACTION },
	{ schema: z_U__plans_plan_run_ai_text_Params, task: TEXT_TASK.LANGUAGE_DETECTION },
]

describe("U__plans_plan_run_ai schema validation", () => {
	describe("ocr", () => {
		it("accepts ocr params", () => {
			const r = z_U__plans_plan_run_ai_ocr_Params.parse({
				task: OCR_TASK.IMAGE_TO_STRING,
				params: { lang: OCR_LANG_ISO.ENG },
			})
			expect(r.task).toBe(OCR_TASK.IMAGE_TO_STRING)
		})

		it("accepts ocr without params", () => {
			const r = z_U__plans_plan_run_ai_ocr_Params.parse({ task: OCR_TASK.IMAGE_TO_STRING })
			expect(r.task).toBe(OCR_TASK.IMAGE_TO_STRING)
		})

		it("rejects unknown lang", () => {
			expect(() =>
				z_U__plans_plan_run_ai_ocr_Params.parse({ task: OCR_TASK.IMAGE_TO_STRING, params: { lang: "xx_XX" } }),
			).toThrow()
		})

		it("rejects missing task", () => {
			expect(() => z_U__plans_plan_run_ai_ocr_Params.parse({})).toThrow()
		})

		it("rejects unknown task", () => {
			expect(() => z_U__plans_plan_run_ai_ocr_Params.parse({ task: IMAGE_TASK.IMAGE_TO_TEXT })).toThrow()
		})
	})

	describe("text", () => {
		it("accepts translation", () => {
			const r = z_U__plans_plan_run_ai_text_translation_Params.parse({
				task: TEXT_TASK.TRANSLATION,
				params: { source: LANG_ISO.en_EN, target: LANG_ISO.fr_FR },
			})
			expect(r.task).toBe(TEXT_TASK.TRANSLATION)
		})

		it("discriminated union accepts translation", () => {
			const r = z_U__plans_plan_run_ai_text_Params.parse({
				task: TEXT_TASK.TRANSLATION,
				params: { source: LANG_ISO.en_EN, target: LANG_ISO.fr_FR },
			})
			expect(r.task).toBe(TEXT_TASK.TRANSLATION)
		})

		it("rejects translation without params", () => {
			expect(() => z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.TRANSLATION })).toThrow()
		})

		it("language-detection accepts params undefined", () => {
			const r = z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.LANGUAGE_DETECTION, params: undefined })
			expect(r.task).toBe(TEXT_TASK.LANGUAGE_DETECTION)
		})

		it("language-detection rejects params object", () => {
			expect(() =>
				z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.LANGUAGE_DETECTION, params: { foo: "bar" } }),
			).toThrow()
		})

		it("similarity accepts sentences with and without threshold", () => {
			for (const params of [{ sentences: ["a", "b"] }, { sentences: ["a"], threshold: 0.8 }]) {
				expect(z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.SIMILARITY, params })).toEqual({
					task: TEXT_TASK.SIMILARITY,
					params,
				})
			}
		})

		it.each([
			["missing params", undefined],
			["no sentences", {}],
			["empty sentences", { sentences: [] }],
			["sentences not an array", { sentences: "a" }],
			["threshold > 1", { sentences: ["a"], threshold: 1.5 }],
			["threshold < 0", { sentences: ["a"], threshold: -0.1 }],
		])("similarity rejects %s", (_label, params) => {
			expect(() => z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.SIMILARITY, params })).toThrow()
		})

		it("keyword-extraction accepts missing params", () => {
			const r = z_U__plans_plan_run_ai_text_keyword_extraction_Params.parse({ task: TEXT_TASK.KEYWORD_EXTRACTION })
			expect(r.task).toBe(TEXT_TASK.KEYWORD_EXTRACTION)
		})

		it("keyword-extraction accepts params.top", () => {
			const r = z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: { top: 15 } })
			expect(r).toEqual({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: { top: 15 } })
		})

		it("keyword-extraction accepts params without top", () => {
			const r = z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: {} })
			expect(r.task).toBe(TEXT_TASK.KEYWORD_EXTRACTION)
		})

		it.each([0, -3, 2.5, "10"])("keyword-extraction rejects params.top = %s", (top) => {
			expect(() =>
				z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: { top } }),
			).toThrow()
		})

		it.each([LANG_ISO.fr_FR, LANG_ISO.ko_KR, LANG_ISO.arz_EG])("keyword-extraction accepts params.lang = %s", (lang) => {
			const r = z_U__plans_plan_run_ai_text_Params.parse({
				task: TEXT_TASK.KEYWORD_EXTRACTION,
				params: { top: 10, lang },
			})
			expect(r).toEqual({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: { top: 10, lang } })
		})

		it.each(["fr", "auto", "zh_TW", "xx_XX", 33])("keyword-extraction rejects params.lang = %s", (lang) => {
			expect(() =>
				z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.KEYWORD_EXTRACTION, params: { lang } }),
			).toThrow()
		})

		it("question-answering accepts question with and without min-score", () => {
			for (const params of [{ question: "What is the delivery date?" }, { question: "q", "min-score": 0 }]) {
				expect(z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.QUESTION_ANSWERING, params })).toEqual({
					task: TEXT_TASK.QUESTION_ANSWERING,
					params,
				})
			}
		})

		it.each([
			["missing params", undefined],
			["empty question", { question: "" }],
			["question not a string", { question: 3 }],
			["min-score > 1", { question: "q", "min-score": 1.5 }],
			["min-score < 0", { question: "q", "min-score": -0.1 }],
			["min-score not a number", { question: "q", "min-score": "0.5" }],
		])("question-answering rejects %s", (_label, params) => {
			expect(() => z_U__plans_plan_run_ai_text_Params.parse({ task: TEXT_TASK.QUESTION_ANSWERING, params })).toThrow()
		})

		it("language-detection accepts missing params", () => {
			const r = z_U__plans_plan_run_ai_text_language_detection_Params.parse({ task: TEXT_TASK.LANGUAGE_DETECTION })
			expect(r.task).toBe(TEXT_TASK.LANGUAGE_DETECTION)
		})

		it("rejects unknown task", () => {
			expect(() => z_U__plans_plan_run_ai_text_Params.parse({ task: "nope" })).toThrow()
		})
	})

	describe("image", () => {
		it("accepts image-to-text", () => {
			const r = z_U__plans_plan_run_ai_image_Params.parse({ task: IMAGE_TASK.IMAGE_TO_TEXT, params: undefined })
			expect(r.task).toBe(IMAGE_TASK.IMAGE_TO_TEXT)
		})

		it("accepts image-to-text without params key (config.yml regression)", () => {
			const r = z_U__plans_plan_run_ai_image_Params.parse({ task: IMAGE_TASK.IMAGE_TO_TEXT })
			expect(r.task).toBe(IMAGE_TASK.IMAGE_TO_TEXT)
			expect(r.params).toBeUndefined()
		})

		it("accepts visual-question-answering with question", () => {
			const r = z_U__plans_plan_run_ai_image_visual_question_answering_Params.parse({
				task: IMAGE_TASK.VISUAL_QUESTION_ANSWERING,
				params: { question: "What is this?" },
			})
			expect(r.task).toBe(IMAGE_TASK.VISUAL_QUESTION_ANSWERING)
		})

		it("rejects visual-question-answering without params", () => {
			expect(() => z_U__plans_plan_run_ai_image_Params.parse({ task: IMAGE_TASK.VISUAL_QUESTION_ANSWERING })).toThrow()
		})

		it("rejects unknown task", () => {
			expect(() => z_U__plans_plan_run_ai_image_Params.parse({ task: "nope" })).toThrow()
		})
	})

	describe("audio", () => {
		it("accepts audio classification", () => {
			const r = z_U__plans_plan_run_ai_audio_Params.parse({ task: AUDIO_TASK.AUDIO_CLASSIFICATION, params: undefined })
			expect(r.task).toBe(AUDIO_TASK.AUDIO_CLASSIFICATION)
		})

		it("accepts automatic-speech-recognition without params", () => {
			const r = z_U__plans_plan_run_ai_audio_automatic_speech_recognition_Params.parse({
				task: AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION,
			})
			expect(r.task).toBe(AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION)
		})

		it("rejects unknown task", () => {
			expect(() => z_U__plans_plan_run_ai_audio_Params.parse({ task: "nope" })).toThrow()
		})
	})

	describe("no-params tasks accept an omitted params key", () => {
		for (const { schema, task } of NO_PARAM_TASKS) {
			it(`accepts ${task} without params`, () => {
				const r = schema.parse({ task }) as { task: string; params?: unknown }
				expect(r.task).toBe(task)
				expect(r.params).toBeUndefined()
			})
		}
	})

	describe("union", () => {
		it("accepts any variant", () => {
			const r = z_U__plans_plan_run_ai_Params.parse({ task: OCR_TASK.IMAGE_TO_STRING })
			expect(r).toBeDefined()
		})

		it("accepts image-to-text without params (config.yml regression)", () => {
			const r = z_U__plans_plan_run_ai_Params.parse({ task: IMAGE_TASK.IMAGE_TO_TEXT })
			expect(r.task).toBe(IMAGE_TASK.IMAGE_TO_TEXT)
		})

		it("accepts automatic-speech-recognition without params", () => {
			const r = z_U__plans_plan_run_ai_Params.parse({ task: AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION })
			expect(r.task).toBe(AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION)
		})

		for (const task of Object.values(OCR_TASK)) {
			it(`accepts ocr task ${task}`, () => {
				expect(z_U__plans_plan_run_ai_Params.safeParse({ task }).success).toBe(true)
			})
		}

		for (const task of Object.values(IMAGE_TASK)) {
			it(`accepts image task ${task}`, () => {
				const required: Partial<Record<IMAGE_TASK, unknown>> = {
					[IMAGE_TASK.VISUAL_QUESTION_ANSWERING]: { question: "q" },
					[IMAGE_TASK.ZERO_SHOT_CLASSIFICATION]: { labels: ["cat"] },
				}
				const params = required[task]
				expect(z_U__plans_plan_run_ai_Params.safeParse({ task, params }).success).toBe(true)
			})
		}

		for (const task of Object.values(AUDIO_TASK)) {
			it(`accepts audio task ${task}`, () => {
				expect(z_U__plans_plan_run_ai_Params.safeParse({ task }).success).toBe(true)
			})
		}

		it("rejects invalid", () => {
			expect(() => z_U__plans_plan_run_ai_Params.parse({})).toThrow()
		})

		it("rejects unknown task", () => {
			expect(() => z_U__plans_plan_run_ai_Params.parse({ task: "nope" })).toThrow()
		})
	})
})

describe("U__plans_plan_run_Params with AI params", () => {
	const base = {
		ai: AI_ENGINE.IMAGE,
		input: "content",
	}

	it("accepts image-to-text without params (config.yml regression)", () => {
		const r = z_U__plans_plan_run_Params.parse({
			...base,
			task: IMAGE_TASK.IMAGE_TO_TEXT,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: metal placeholder syntax
			output: { description: "${{ $result.text }}" },
		})
		expect(r.task).toBe(IMAGE_TASK.IMAGE_TO_TEXT)
		expect(r.ai).toBe(AI_ENGINE.IMAGE)
	})

	it("accepts image-to-text with explicit params undefined", () => {
		const r = z_U__plans_plan_run_Params.parse({
			...base,
			task: IMAGE_TASK.IMAGE_TO_TEXT,
			params: undefined,
		})
		expect(r.task).toBe(IMAGE_TASK.IMAGE_TO_TEXT)
	})

	it("accepts ocr image-to-string", () => {
		const r = z_U__plans_plan_run_Params.parse({
			ai: AI_ENGINE.OCR,
			input: "content",
			task: OCR_TASK.IMAGE_TO_STRING,
			params: { lang: OCR_LANG_ISO.FRA },
		})
		expect(r.task).toBe(OCR_TASK.IMAGE_TO_STRING)
	})

	it("accepts text translation", () => {
		const r = z_U__plans_plan_run_Params.parse({
			ai: AI_ENGINE.TEXT,
			input: "content",
			task: TEXT_TASK.TRANSLATION,
			params: { source: LANG_ISO.en_EN, target: LANG_ISO.fr_FR },
		})
		expect(r.task).toBe(TEXT_TASK.TRANSLATION)
	})

	it("accepts audio classification without params", () => {
		const r = z_U__plans_plan_run_Params.parse({
			ai: AI_ENGINE.AUDIO,
			input: "content",
			task: AUDIO_TASK.AUDIO_CLASSIFICATION,
		})
		expect(r.task).toBe(AUDIO_TASK.AUDIO_CLASSIFICATION)
	})

	it("rejects missing input", () => {
		expect(() => z_U__plans_plan_run_Params.parse({ ai: AI_ENGINE.IMAGE, task: IMAGE_TASK.IMAGE_TO_TEXT })).toThrow()
	})

	it("rejects unknown ai engine", () => {
		expect(() =>
			z_U__plans_plan_run_Params.parse({ ai: "nope", input: "content", task: IMAGE_TASK.IMAGE_TO_TEXT }),
		).toThrow()
	})

	it("rejects unknown task", () => {
		expect(() => z_U__plans_plan_run_Params.parse({ ...base, task: "nope" })).toThrow()
	})

	it("applies on-error defaults", () => {
		const r = z_U__plans_plan_run_Params.parse({ ...base, task: IMAGE_TASK.IMAGE_TO_TEXT })
		expect(r.output).toBeNull()
		expect(r["on-error"]).toBeDefined()
	})
})

describe("AI params type inference", () => {
	it("infers task literal types", () => {
		expectTypeOf<U__plans_plan_run_ai_audio_Params["task"]>().toEqualTypeOf<AUDIO_TASK>()
		expectTypeOf<U__plans_plan_run_ai_image_image_to_text_Params["task"]>().toEqualTypeOf<IMAGE_TASK.IMAGE_TO_TEXT>()
		expectTypeOf<U__plans_plan_run_ai_ocr_Params["task"]>().toEqualTypeOf<OCR_TASK>()
	})

	it("infers params as optional undefined for no-param tasks", () => {
		expectTypeOf<U__plans_plan_run_ai_image_image_to_text_Params["params"]>().toEqualTypeOf<undefined>()
		expectTypeOf<U__plans_plan_run_ai_text_language_detection_Params["params"]>().toEqualTypeOf<undefined>()
		expectTypeOf<U__plans_plan_run_ai_audio_audio_classification_Params["params"]>().toEqualTypeOf<undefined>()
	})

	it("infers required params for param tasks", () => {
		expectTypeOf<U__plans_plan_run_ai_text_translation_Params["params"]>().toMatchTypeOf<{
			source: string
			target: string
		}>()
		expectTypeOf<U__plans_plan_run_ai_image_visual_question_answering_Params["params"]>().toMatchTypeOf<{
			question: string
		}>()
	})

	it("infers the AI union task type", () => {
		expectTypeOf<U__plans_plan_run_ai_Params["task"]>().toMatchTypeOf<string>()
	})
})

describe("U__plans_plan_run_ai new tasks", () => {
	const ok = (value: unknown) => expect(z_U__plans_plan_run_ai_Params.safeParse(value).success).toBe(true)
	const ko = (value: unknown) => expect(z_U__plans_plan_run_ai_Params.safeParse(value).success).toBe(false)

	describe("text", () => {
		it("zero-shot-classification-en is accepted like -xx", () => {
			ok({ task: TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN, params: { labels: ["a", "b"] } })
			ko({ task: TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN })
		})

		it("pii-detection: params optional, labels non-empty, threshold 0-1", () => {
			ok({ task: TEXT_TASK.PII_DETECTION })
			ok({ task: TEXT_TASK.PII_DETECTION, params: { labels: ["email", "iban"], threshold: 0.4 } })
			ko({ task: TEXT_TASK.PII_DETECTION, params: { labels: [] } })
			ko({ task: TEXT_TASK.PII_DETECTION, params: { threshold: 2 } })
		})

		it("entity-extraction: labels required", () => {
			ok({ task: TEXT_TASK.ENTITY_EXTRACTION, params: { labels: ["product"] } })
			ko({ task: TEXT_TASK.ENTITY_EXTRACTION })
			ko({ task: TEXT_TASK.ENTITY_EXTRACTION, params: { labels: [] } })
		})

		it("structured-extraction: template object or string, optional examples", () => {
			ok({ task: TEXT_TASK.STRUCTURED_EXTRACTION, params: { template: { total: "", items: [] } } })
			ok({ task: TEXT_TASK.STRUCTURED_EXTRACTION, params: { template: '{"total": ""}', "max-tokens": 256 } })
			ok({
				task: TEXT_TASK.STRUCTURED_EXTRACTION,
				params: { template: { total: "" }, examples: [{ input: "Total 12 EUR", output: { total: "12 EUR" } }] },
			})
			ko({ task: TEXT_TASK.STRUCTURED_EXTRACTION })
			ko({ task: TEXT_TASK.STRUCTURED_EXTRACTION, params: { template: "" } })
			ko({ task: TEXT_TASK.STRUCTURED_EXTRACTION, params: { template: {}, "max-tokens": 0 } })
		})

		it("embedding: params optional", () => {
			ok({ task: TEXT_TASK.EMBEDDING })
			ok({ task: TEXT_TASK.EMBEDDING, params: { normalize: false } })
			ko({ task: TEXT_TASK.EMBEDDING, params: { normalize: "yes" } })
		})

		it("few-shot-classification: examples per label required", () => {
			ok({ task: TEXT_TASK.FEW_SHOT_CLASSIFICATION, params: { examples: { billing: ["refund please"] }, threshold: 0.4 } })
			ko({ task: TEXT_TASK.FEW_SHOT_CLASSIFICATION, params: { examples: {} } })
			ko({ task: TEXT_TASK.FEW_SHOT_CLASSIFICATION, params: { examples: { billing: [] } } })
			ko({ task: TEXT_TASK.FEW_SHOT_CLASSIFICATION })
		})

		it("address-parsing: optional 2-letter language / country", () => {
			ok({ task: TEXT_TASK.ADDRESS_PARSING })
			ok({ task: TEXT_TASK.ADDRESS_PARSING, params: { language: "fr", country: "FR" } })
			ko({ task: TEXT_TASK.ADDRESS_PARSING, params: { country: "France" } })
		})

		it("value-normalization: type required", () => {
			ok({ task: TEXT_TASK.VALUE_NORMALIZATION, params: { type: "date", lang: "fr", "date-order": "DMY" } })
			ok({ task: TEXT_TASK.VALUE_NORMALIZATION, params: { type: "amount", currency: "EUR" } })
			ko({ task: TEXT_TASK.VALUE_NORMALIZATION })
			ko({ task: TEXT_TASK.VALUE_NORMALIZATION, params: { type: "color" } })
			ko({ task: TEXT_TASK.VALUE_NORMALIZATION, params: { type: "date", "date-order": "DDMMYY" } })
		})
	})

	describe("image", () => {
		it("zero-shot-classification: labels required, template needs {}", () => {
			ok({
				task: IMAGE_TASK.ZERO_SHOT_CLASSIFICATION,
				params: { labels: ["chat", "chien"], template: "une photo de {}." },
			})
			ko({ task: IMAGE_TASK.ZERO_SHOT_CLASSIFICATION })
			ko({ task: IMAGE_TASK.ZERO_SHOT_CLASSIFICATION, params: { labels: ["cat"], template: "a photo" } })
		})

		it("barcode-reading: optional formats", () => {
			ok({ task: IMAGE_TASK.BARCODE_READING })
			ok({ task: IMAGE_TASK.BARCODE_READING, params: { formats: ["QRCode", "EAN13"] } })
			ko({ task: IMAGE_TASK.BARCODE_READING, params: { formats: [] } })
		})

		it("anonymization: method / threshold / format", () => {
			ok({ task: IMAGE_TASK.ANONYMIZATION })
			ok({ task: IMAGE_TASK.ANONYMIZATION, params: { method: "pixelate", threshold: 0.7, format: "png" } })
			ko({ task: IMAGE_TASK.ANONYMIZATION, params: { method: "erase" } })
			ko({ task: IMAGE_TASK.ANONYMIZATION, params: { format: "gif" } })
		})
	})

	describe("ocr", () => {
		it("handwriting-to-string takes no params, image-to-string keeps lang", () => {
			ok({ task: OCR_TASK.HANDWRITING_TO_STRING })
			ko({ task: OCR_TASK.HANDWRITING_TO_STRING, params: { lang: OCR_LANG_ISO.FRA } })
			ok({ task: OCR_TASK.IMAGE_TO_STRING, params: { lang: OCR_LANG_ISO.FRA } })
		})
	})

	describe("audio", () => {
		it("speaker-diarization: optional speakers / max-speakers / language", () => {
			ok({ task: AUDIO_TASK.SPEAKER_DIARIZATION })
			ok({ task: AUDIO_TASK.SPEAKER_DIARIZATION, params: { speakers: 2, language: "fr" } })
			ok({ task: AUDIO_TASK.SPEAKER_DIARIZATION, params: { "max-speakers": 5 } })
			ko({ task: AUDIO_TASK.SPEAKER_DIARIZATION, params: { speakers: 0 } })
			ko({ task: AUDIO_TASK.SPEAKER_DIARIZATION, params: { speakers: 1.5 } })
		})
	})

	describe("document", () => {
		it("parsing: optional format / ocr / max-pages", () => {
			ok({ task: DOCUMENT_TASK.PARSING })
			ok({ task: DOCUMENT_TASK.PARSING, params: { format: "json", ocr: false, "max-pages": 3 } })
			ko({ task: DOCUMENT_TASK.PARSING, params: { format: "docx" } })
		})

		it("table-extraction: optional ocr / max-pages", () => {
			ok({ task: DOCUMENT_TASK.TABLE_EXTRACTION })
			ok({ task: DOCUMENT_TASK.TABLE_EXTRACTION, params: { ocr: true } })
			ko({ task: DOCUMENT_TASK.TABLE_EXTRACTION, params: { "max-pages": -1 } })
		})
	})

	describe("data", () => {
		it("anomaly-detection: contamination auto or (0, 0.5]", () => {
			ok({ task: DATA_TASK.ANOMALY_DETECTION })
			ok({ task: DATA_TASK.ANOMALY_DETECTION, params: { contamination: "auto" } })
			ok({ task: DATA_TASK.ANOMALY_DETECTION, params: { contamination: 0.05 } })
			ko({ task: DATA_TASK.ANOMALY_DETECTION, params: { contamination: 0 } })
			ko({ task: DATA_TASK.ANOMALY_DETECTION, params: { contamination: 0.6 } })
		})

		it("forecasting: horizon required, quantiles in (0, 1)", () => {
			ok({ task: DATA_TASK.FORECASTING, params: { horizon: 7 } })
			ok({ task: DATA_TASK.FORECASTING, params: { horizon: 12, quantiles: [0.1, 0.9] } })
			ko({ task: DATA_TASK.FORECASTING })
			ko({ task: DATA_TASK.FORECASTING, params: { horizon: 0 } })
			ko({ task: DATA_TASK.FORECASTING, params: { horizon: 7, quantiles: [1] } })
		})

		it("column-type-detection: optional labels / sample", () => {
			ok({ task: DATA_TASK.COLUMN_TYPE_DETECTION })
			ok({ task: DATA_TASK.COLUMN_TYPE_DETECTION, params: { labels: ["product"], sample: 100 } })
			ko({ task: DATA_TASK.COLUMN_TYPE_DETECTION, params: { sample: 0 } })
		})
	})

	it("run step accepts the document and data engines", () => {
		expect(
			z_U__plans_plan_run_Params.safeParse({
				ai: AI_ENGINE.DATA,
				task: DATA_TASK.FORECASTING,
				input: "history",
				params: { horizon: 3 },
			}).success,
		).toBe(true)
		expect(
			z_U__plans_plan_run_Params.safeParse({ ai: AI_ENGINE.DOCUMENT, task: DOCUMENT_TASK.PARSING, input: "pdf" }).success,
		).toBe(true)
	})
})
