//
//
//
import { z } from "zod"
//
import { DATA_TASK } from "../consts/DATA"

//
export const z_U__plans_plan_run_ai_data_anomaly_detection_Params = z.object({
	task: z.literal(DATA_TASK.ANOMALY_DETECTION),
	params: z
		.object({
			// expected share of outliers (default "auto")
			contamination: z.union([z.number().gt(0).max(0.5), z.literal("auto")]).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_data_forecasting_Params = z.object({
	task: z.literal(DATA_TASK.FORECASTING),
	params: z.object({
		// number of future points
		horizon: z.int().min(1).max(366),
		quantiles: z.array(z.number().gt(0).lt(1)).min(1).optional(),
	}),
})

export const z_U__plans_plan_run_ai_data_column_type_detection_Params = z.object({
	task: z.literal(DATA_TASK.COLUMN_TYPE_DETECTION),
	params: z
		.object({
			// extra semantic types, e.g. product, company
			labels: z.array(z.string().min(1)).min(1).optional(),
			// max distinct values checked by the model (default 200)
			sample: z.int().min(1).max(5000).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_data_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_data_anomaly_detection_Params,
	z_U__plans_plan_run_ai_data_forecasting_Params,
	z_U__plans_plan_run_ai_data_column_type_detection_Params,
])

//
export type U__plans_plan_run_ai_data_anomaly_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_data_anomaly_detection_Params
>
export type U__plans_plan_run_ai_data_forecasting_Params = z.infer<
	typeof z_U__plans_plan_run_ai_data_forecasting_Params
>
export type U__plans_plan_run_ai_data_column_type_detection_Params = z.infer<
	typeof z_U__plans_plan_run_ai_data_column_type_detection_Params
>
export type U__plans_plan_run_ai_data_Params = z.infer<typeof z_U__plans_plan_run_ai_data_Params>
