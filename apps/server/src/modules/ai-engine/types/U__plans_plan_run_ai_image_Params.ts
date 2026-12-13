//
//
//
import { z } from "zod"
//
import { IMAGE_ANONYMIZATION_METHOD, IMAGE_FORMAT, IMAGE_TASK } from "../consts/IMAGE"

//
export const z_U__plans_plan_run_ai_image_image_classification_Params = z.object({
	task: z.literal(IMAGE_TASK.IMAGE_CLASSIFICATION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_image_image_segmentation_Params = z.object({
	task: z.literal(IMAGE_TASK.IMAGE_SEGMENTATION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_image_object_detection_Params = z.object({
	task: z.literal(IMAGE_TASK.OBJECT_DETECTION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_image_image_to_text_Params = z.object({
	task: z.literal(IMAGE_TASK.IMAGE_TO_TEXT),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_image_visual_question_answering_Params = z.object({
	task: z.literal(IMAGE_TASK.VISUAL_QUESTION_ANSWERING),
	params: z.object({
		question: z.string(),
	}),
})

export const z_U__plans_plan_run_ai_image_zero_shot_classification_Params = z.object({
	task: z.literal(IMAGE_TASK.ZERO_SHOT_CLASSIFICATION),
	params: z.object({
		labels: z.array(z.string().min(1)).min(1),
		// hypothesis template containing `{}`, e.g. "a photo of {}."
		template: z.string().includes("{}").optional(),
	}),
})

export const z_U__plans_plan_run_ai_image_barcode_reading_Params = z.object({
	task: z.literal(IMAGE_TASK.BARCODE_READING),
	params: z
		.object({
			// zxing-cpp format names, e.g. QRCode, EAN13, Code128, DataMatrix (default: all)
			formats: z.array(z.string().min(1)).min(1).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_image_anonymization_Params = z.object({
	task: z.literal(IMAGE_TASK.ANONYMIZATION),
	params: z
		.object({
			method: z.enum(IMAGE_ANONYMIZATION_METHOD).optional(),
			threshold: z.number().min(0).max(1).optional(),
			format: z.enum(IMAGE_FORMAT).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_image_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_image_image_classification_Params,
	z_U__plans_plan_run_ai_image_image_segmentation_Params,
	z_U__plans_plan_run_ai_image_object_detection_Params,
	z_U__plans_plan_run_ai_image_image_to_text_Params,
	z_U__plans_plan_run_ai_image_visual_question_answering_Params,
	z_U__plans_plan_run_ai_image_zero_shot_classification_Params,
	z_U__plans_plan_run_ai_image_barcode_reading_Params,
	z_U__plans_plan_run_ai_image_anonymization_Params,
])

//
export type U__plans_plan_run_ai_image_image_classification_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_image_classification_Params
>
export type U__plans_plan_run_ai_image_image_segmentation_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_image_segmentation_Params
>
export type U__plans_plan_run_ai_image_object_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_object_detection_Params
>
export type U__plans_plan_run_ai_image_image_to_text_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_image_to_text_Params
>
export type U__plans_plan_run_ai_image_visual_question_answering_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_visual_question_answering_Params
>
export type U__plans_plan_run_ai_image_zero_shot_classification_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_zero_shot_classification_Params
>
export type U__plans_plan_run_ai_image_barcode_reading_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_barcode_reading_Params
>
export type U__plans_plan_run_ai_image_anonymization_Params = z.infer<
	typeof z_U__plans_plan_run_ai_image_anonymization_Params
>
export type U__plans_plan_run_ai_image_Params = z.infer<typeof z_U__plans_plan_run_ai_image_Params>
