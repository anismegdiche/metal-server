//
//
//

import { Logger } from "@metal/logger"
import { isUndefined, merge, omitBy } from "lodash-es"
//
import { Assert } from "../../../utils/Assert"
import { HttpErrorBadRequest } from "../../errors/HttpErrors"
import { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { absAiEngine } from "../base/absAiEngine"
import type { IAiEngine } from "../base/IAiEngine"
import { DATA_TABLE_TASKS, DATA_TASK } from "../consts/DATA"
import {
	DataAnomalyDetectionDockerService,
	DataColumnTypeDetectionDockerService,
	DataForecastingDockerService,
} from "../docker-services/DataDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_data_anomaly_detection_Params,
	U__plans_plan_run_ai_data_column_type_detection_Params,
	U__plans_plan_run_ai_data_forecasting_Params,
	U__plans_plan_run_ai_data_Params,
} from "../types/U__plans_plan_run_ai_data_Params"

//
type TNumber = number | null

/** "12,5" / " 3.1 " / 7 → number; empty or not numeric → null */
export function ToNumber(value: unknown): TNumber {
	if (value === null || value === undefined) return null
	if (typeof value === "number") return Number.isFinite(value) ? value : null
	if (typeof value === "boolean") return value ? 1 : 0
	const text = String(value).trim().replace(/\s/g, "").replace(",", ".")
	if (text === "") return null
	const n = Number(text)
	return Number.isFinite(n) ? n : null
}

/** A series from an array, a JSON array string ("[1, 2, 3]") or a delimited string ("1;2;3") */
export function ToSeries(value: unknown): TNumber[] {
	let list: unknown = value
	if (typeof value === "string") {
		const text = value.trim()
		try {
			list = text.startsWith("[") ? JSON.parse(text) : text.split(/[;|\s]+/)
		} catch {
			throw new HttpErrorBadRequest(`Invalid series: ${text.slice(0, 50)}`)
		}
	}
	if (!Array.isArray(list)) throw new HttpErrorBadRequest("A series must be an array of numbers")
	return list.map(ToNumber)
}

//
/** Numeric / tabular tasks */
export class Data extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.DATA
	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}
	DEFAULT: U__plans_plan_run_ai_data_Params = {
		task: DATA_TASK.ANOMALY_DETECTION,
		params: undefined,
	}

	@Logger.LogFunction()
	async Prepare(): Promise<void> {
		this.AiDockerService = {
			[`${AI_ENGINE.DATA}-${DATA_TASK.ANOMALY_DETECTION}`]: DataAnomalyDetectionDockerService,
			[`${AI_ENGINE.DATA}-${DATA_TASK.FORECASTING}`]: DataForecastingDockerService,
			[`${AI_ENGINE.DATA}-${DATA_TASK.COLUMN_TYPE_DETECTION}`]: DataColumnTypeDetectionDockerService,
		}

		this.RunTask = {
			[DATA_TASK.ANOMALY_DETECTION]: async (args: TAiArguments) => (await this.AnomalyDetection([args]))[0] ?? null,
			[DATA_TASK.FORECASTING]: async (args: TAiArguments) => (await this.Forecasting([args]))[0] ?? null,
			[DATA_TASK.COLUMN_TYPE_DETECTION]: async (args: TAiArguments) => (await this.ColumnTypeDetection([args]))[0] ?? null,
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

		Logger.Debug(`${Logger.Out} Successfully initialized Data instance '${this.InstanceName}'`)
	}

	_task(args: TAiArguments | undefined): DATA_TASK {
		const { task } = merge({}, this.DEFAULT, args) as U__plans_plan_run_ai_data_Params
		Assert.Condition(Object.values(DATA_TASK).includes(task as DATA_TASK), `Invalid data task: ${task}`)
		return task as DATA_TASK
	}

	/**
	 * A single row. Table-level tasks (DATA_TABLE_TASKS) are rejected: a score computed on one row
	 * would be meaningless, they need every row of the step (RunBatch).
	 */
	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const task = this._task(args)
		if (DATA_TABLE_TASKS.has(task))
			throw new HttpErrorBadRequest(`${AI_ENGINE.DATA}-${task} works on all the rows of the step, not on a single row`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		if (argsList.length === 0) return []
		const task = this._task(argsList[0])
		await this.WaitHealthy()
		switch (task) {
			case DATA_TASK.ANOMALY_DETECTION:
				return this.AnomalyDetection(argsList)
			case DATA_TASK.COLUMN_TYPE_DETECTION:
				return this.ColumnTypeDetection(argsList)
			default:
				return this.Forecasting(argsList)
		}
	}

	_checkLength(task: DATA_TASK, list: unknown, expected: number): asserts list is unknown[] {
		if (!Array.isArray(list) || list.length !== expected)
			throw new Error(`${task} batch length mismatch: expected ${expected}, got ${(list as unknown[])?.length}`)
	}

	@Logger.LogFunction(true)
	async AnomalyDetection(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const { params } = argsList[0] as U__plans_plan_run_ai_data_anomaly_detection_Params
		// a number, or a feature vector, per row
		const inputs = argsList.map(({ data }) => (Array.isArray(data) ? data.map(ToNumber) : ToNumber(data)))
		const _params = omitBy({ contamination: params?.contamination }, isUndefined)

		const response = await this._postData(inputs as unknown as string[], _params)
		const list = response.data?.result
		this._checkLength(DATA_TASK.ANOMALY_DETECTION, list, inputs.length)
		return list.map((anomaly) => ({ anomaly: anomaly ?? null }))
	}

	@Logger.LogFunction(true)
	async Forecasting(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const { params } = argsList[0] as U__plans_plan_run_ai_data_forecasting_Params
		Assert.Var(params?.horizon, "params.horizon is required")

		const inputs = argsList.map(({ data }) => ToSeries(data))
		const _params = omitBy({ horizon: params.horizon, quantiles: params.quantiles }, isUndefined)

		const response = await this._postData(inputs as unknown as string[], _params)
		const list = response.data?.result
		this._checkLength(DATA_TASK.FORECASTING, list, inputs.length)
		return list.map((forecast) => ({ forecast }))
	}

	@Logger.LogFunction(true)
	async ColumnTypeDetection(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const { params } = argsList[0] as U__plans_plan_run_ai_data_column_type_detection_Params
		const inputs = argsList.map(({ data }) => (data === undefined ? null : data))
		const _params = omitBy({ labels: params?.labels, sample: params?.sample }, isUndefined)

		const response = await this._postData(inputs as string[], _params)
		const { column, values } = response.data?.result ?? {}
		this._checkLength(DATA_TASK.COLUMN_TYPE_DETECTION, values, inputs.length)
		return values.map((value) => ({ column, value }))
	}
}
