//
//
//
import { z } from "zod"
//
import { OCR_LANG_ISO, OCR_TASK } from "../consts/OCR"

//
export const z_U__plans_plan_run_ai_ocr_image_to_string_Params = z.object({
	task: z.literal(OCR_TASK.IMAGE_TO_STRING),
	params: z
		.object({
			lang: z.enum(OCR_LANG_ISO),
		})
		.optional(),
})

// handwriting recognition is English only: no params
export const z_U__plans_plan_run_ai_ocr_handwriting_to_string_Params = z.object({
	task: z.literal(OCR_TASK.HANDWRITING_TO_STRING),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_ocr_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_ocr_image_to_string_Params,
	z_U__plans_plan_run_ai_ocr_handwriting_to_string_Params,
])

//
export type U__plans_plan_run_ai_ocr_image_to_string_Params = z.infer<
	typeof z_U__plans_plan_run_ai_ocr_image_to_string_Params
>
export type U__plans_plan_run_ai_ocr_handwriting_to_string_Params = z.infer<
	typeof z_U__plans_plan_run_ai_ocr_handwriting_to_string_Params
>
export type U__plans_plan_run_ai_ocr_Params = z.infer<typeof z_U__plans_plan_run_ai_ocr_Params>
