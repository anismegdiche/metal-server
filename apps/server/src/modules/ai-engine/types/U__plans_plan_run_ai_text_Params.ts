//
//
//

import { z_T_IntPositive } from "@metal/types"
import { z } from "zod"
import { LANG_ISO } from "../consts/LANG"
//
import { TEXT_KEYWORD_EXTRACTION_ISO, TEXT_TASK, TEXT_VALUE_TYPE } from "../consts/TEXT"

//
export const z_T_AiText_param_top = z_T_IntPositive.nullable()

export const z_U__plans_plan_run_ai_text_translation_Params = z.object({
	task: z.literal(TEXT_TASK.TRANSLATION),
	params: z.object({
		source: z.enum(LANG_ISO),
		target: z.enum(LANG_ISO),
	}),
})

export const z_U__plans_plan_run_ai_text_sentiment_analysis_Params = z.object({
	task: z.literal(TEXT_TASK.SENTIMENT_ANALYSIS),
	params: z
		.object({
			top: z_T_AiText_param_top.optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_question_answering_Params = z.object({
	task: z.literal(TEXT_TASK.QUESTION_ANSWERING),
	params: z.object({
		question: z.string().min(1),
		// below it, the answer is reported as not found (extractive: no span reaches it)
		"min-score": z.number().min(0).max(1).optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_summarization_Params = z.object({
	task: z.literal(TEXT_TASK.SUMMARIZATION),
	params: z.object({
		"max-length": z_T_IntPositive,
		"min-length": z_T_IntPositive,
	}),
})

export const z_U__plans_plan_run_ai_text_zero_shot_classification_Params = z.object({
	task: z.enum([TEXT_TASK.ZERO_SHOT_CLASSIFICATION_XX, TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN]),
	params: z.object({
		labels: z.array(z.string()),
		prompt: z.string().optional(),
		threshold: z.number().min(0).max(1).optional(),
		"classification-type": z.enum(["single-label", "multi-label"]).optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_ner_Params = z.object({
	task: z.literal(TEXT_TASK.NER),
	params: z
		.object({
			grouped: z.boolean().optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_toxicity_detection_Params = z.object({
	task: z.literal(TEXT_TASK.TOXICITY_DETECTION),
	params: z
		.object({
			top: z_T_AiText_param_top.optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_keyword_extraction_Params = z.object({
	task: z.literal(TEXT_TASK.KEYWORD_EXTRACTION),
	params: z
		.object({
			top: z_T_AiText_param_top.optional(),
			lang: z.enum(TEXT_KEYWORD_EXTRACTION_ISO).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_language_detection_Params = z.object({
	task: z.literal(TEXT_TASK.LANGUAGE_DETECTION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_text_similarity_Params = z.object({
	task: z.literal(TEXT_TASK.SIMILARITY),
	params: z.object({
		// candidates compared with the input (one sentence = paraphrase check)
		sentences: z.array(z.string()).min(1),
		// when set, each result gets `match: score >= threshold`
		threshold: z.number().min(0).max(1).optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_emotion_detection_Params = z.object({
	task: z.literal(TEXT_TASK.EMOTION_DETECTION),
	params: z
		.object({
			top: z_T_AiText_param_top.optional(),
		})
		.optional(),
})

export const z_T_AiText_param_threshold = z.number().min(0).max(1)

export const z_U__plans_plan_run_ai_text_pii_detection_Params = z.object({
	task: z.literal(TEXT_TASK.PII_DETECTION),
	params: z
		.object({
			// PII types to look for (defaults to the service list: person, email, phone number, iban...)
			labels: z.array(z.string().min(1)).min(1).optional(),
			threshold: z_T_AiText_param_threshold.optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_entity_extraction_Params = z.object({
	task: z.literal(TEXT_TASK.ENTITY_EXTRACTION),
	params: z.object({
		labels: z.array(z.string().min(1)).min(1),
		threshold: z_T_AiText_param_threshold.optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_structured_extraction_Params = z.object({
	task: z.literal(TEXT_TASK.STRUCTURED_EXTRACTION),
	params: z.object({
		// NuExtract template, e.g. { invoice_number: "", total: "", items: [] }
		template: z.union([z.record(z.string(), z.unknown()), z.string().min(1)]),
		examples: z
			.array(
				z.object({
					input: z.string(),
					output: z.record(z.string(), z.unknown()),
				}),
			)
			.optional(),
		"max-tokens": z_T_IntPositive.optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_embedding_Params = z.object({
	task: z.literal(TEXT_TASK.EMBEDDING),
	params: z
		.object({
			normalize: z.boolean().optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_few_shot_classification_Params = z.object({
	task: z.literal(TEXT_TASK.FEW_SHOT_CLASSIFICATION),
	params: z.object({
		// label -> example texts
		examples: z
			.record(z.string().min(1), z.array(z.string().min(1)).min(1))
			.refine((examples) => Object.keys(examples).length > 0, "examples must have at least one label"),
		// below it, label is null
		threshold: z_T_AiText_param_threshold.optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_address_parsing_Params = z.object({
	task: z.literal(TEXT_TASK.ADDRESS_PARSING),
	params: z
		.object({
			// ISO 639-1 / ISO 3166-1 alpha-2 hints
			language: z.string().length(2).optional(),
			country: z.string().length(2).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_text_value_normalization_Params = z.object({
	task: z.literal(TEXT_TASK.VALUE_NORMALIZATION),
	params: z.object({
		type: z.enum(TEXT_VALUE_TYPE),
		lang: z.string().length(2).optional(),
		"date-order": z.enum(["DMY", "MDY", "YMD"]).optional(),
		currency: z.string().length(3).optional(),
		timezone: z.string().min(1).optional(),
	}),
})

export const z_U__plans_plan_run_ai_text_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_text_translation_Params,
	z_U__plans_plan_run_ai_text_sentiment_analysis_Params,
	z_U__plans_plan_run_ai_text_question_answering_Params,
	z_U__plans_plan_run_ai_text_summarization_Params,
	z_U__plans_plan_run_ai_text_zero_shot_classification_Params,
	z_U__plans_plan_run_ai_text_ner_Params,
	z_U__plans_plan_run_ai_text_toxicity_detection_Params,
	z_U__plans_plan_run_ai_text_keyword_extraction_Params,
	z_U__plans_plan_run_ai_text_language_detection_Params,
	z_U__plans_plan_run_ai_text_similarity_Params,
	z_U__plans_plan_run_ai_text_emotion_detection_Params,
	z_U__plans_plan_run_ai_text_pii_detection_Params,
	z_U__plans_plan_run_ai_text_entity_extraction_Params,
	z_U__plans_plan_run_ai_text_structured_extraction_Params,
	z_U__plans_plan_run_ai_text_embedding_Params,
	z_U__plans_plan_run_ai_text_few_shot_classification_Params,
	z_U__plans_plan_run_ai_text_address_parsing_Params,
	z_U__plans_plan_run_ai_text_value_normalization_Params,
])

//
export type T_AiText_param_top = z.infer<typeof z_T_AiText_param_top>
export type U__plans_plan_run_ai_text_translation_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_translation_Params
>
export type U__plans_plan_run_ai_text_sentiment_analysis_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_sentiment_analysis_Params
>
export type U__plans_plan_run_ai_text_question_answering_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_question_answering_Params
>
export type U__plans_plan_run_ai_text_summarization_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_summarization_Params
>
export type U__plans_plan_run_ai_text_zero_shot_classification_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_zero_shot_classification_Params
>
export type U__plans_plan_run_ai_text_ner_Params = z.infer<typeof z_U__plans_plan_run_ai_text_ner_Params>
export type U__plans_plan_run_ai_text_toxicity_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_toxicity_detection_Params
>
export type U__plans_plan_run_ai_text_keyword_extraction_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_keyword_extraction_Params
>
export type U__plans_plan_run_ai_text_language_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_language_detection_Params
>
export type U__plans_plan_run_ai_text_similarity_Params = z.infer<typeof z_U__plans_plan_run_ai_text_similarity_Params>
export type U__plans_plan_run_ai_text_emotion_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_emotion_detection_Params
>
export type U__plans_plan_run_ai_text_pii_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_pii_detection_Params
>
export type U__plans_plan_run_ai_text_entity_extraction_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_entity_extraction_Params
>
export type U__plans_plan_run_ai_text_structured_extraction_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_structured_extraction_Params
>
export type U__plans_plan_run_ai_text_embedding_Params = z.infer<typeof z_U__plans_plan_run_ai_text_embedding_Params>
export type U__plans_plan_run_ai_text_few_shot_classification_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_few_shot_classification_Params
>
export type U__plans_plan_run_ai_text_address_parsing_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_address_parsing_Params
>
export type U__plans_plan_run_ai_text_value_normalization_Params = z.infer<
	typeof z_U__plans_plan_run_ai_text_value_normalization_Params
>
export type U__plans_plan_run_ai_text_Params = z.infer<typeof z_U__plans_plan_run_ai_text_Params>
