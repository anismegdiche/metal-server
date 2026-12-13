//
//
//
import { z_T_IntPositive } from "@metal/types"
import { z } from "zod"
//
import { DOCUMENT_FORMAT, DOCUMENT_TASK } from "../consts/DOCUMENT"

//
export const z_U__plans_plan_run_ai_document_parsing_Params = z.object({
	task: z.literal(DOCUMENT_TASK.PARSING),
	params: z
		.object({
			format: z.enum(DOCUMENT_FORMAT).optional(),
			// OCR scanned pages and pictures (default true)
			ocr: z.boolean().optional(),
			"max-pages": z_T_IntPositive.optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_document_table_extraction_Params = z.object({
	task: z.literal(DOCUMENT_TASK.TABLE_EXTRACTION),
	params: z
		.object({
			ocr: z.boolean().optional(),
			"max-pages": z_T_IntPositive.optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_document_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_document_parsing_Params,
	z_U__plans_plan_run_ai_document_table_extraction_Params,
])

//
export type U__plans_plan_run_ai_document_parsing_Params = z.infer<
	typeof z_U__plans_plan_run_ai_document_parsing_Params
>
export type U__plans_plan_run_ai_document_table_extraction_Params = z.infer<
	typeof z_U__plans_plan_run_ai_document_table_extraction_Params
>
export type U__plans_plan_run_ai_document_Params = z.infer<typeof z_U__plans_plan_run_ai_document_Params>
