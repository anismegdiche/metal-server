//
//
//
//

import { createHash } from "node:crypto"
import type { TAny, TUuidv7 } from "@metal/types"
import { JsonUtils } from "@metal/utils"
import { cloneDeep, isEmpty, isObject, isString, merge } from "lodash-es"
//
import type { DataTable, TRow } from "../../../types/DataTable"
import { BoundedDispatcher } from "../../../utils/BoundedDispatcher"
import { Assert } from "../../../utils/Assert"
import { PlaceHolder, RX_JS_CODE } from "../../../utils/PlaceHolder"
import type { TAiArguments, TAiOutput } from "../../ai-engine/@types"
import { AiEngine } from "../../ai-engine/AiEngine"
import { AiDocker } from "../../ai-engine/AiDocker"
import { getAiPerfConfig } from "../../ai-engine/aiPerfConfig"
import { getActiveInstanceCount } from "../../ai-engine/aiInstanceCounts"
import { AI_TABLE_TASKS } from "../../ai-engine/consts/DATA"
import type { IAiEngine } from "../../ai-engine/base/IAiEngine"
import { Sandbox } from "../../sandbox/Sandbox"
import type { TContext } from "../../sandbox/types/TContext"
import { STEP } from "../@consts"
import { type U__plans_plan_run_Params, z_U__plans_plan_run_Params } from "../types/U__plans_params"
import type { U__plans_plan__step_Params } from "../types/U__plans_plan__step"

//
const DEFAULT = {
	output: null,
}

type TPreparedRow = {
	row: TRow
	$context: Partial<TContext>
	args: TAiArguments
	output: U__plans_plan_run_Params["output"]
	key: string
	aiTask: string
	engine: IAiEngine
}

/**
 * Build a per-row context so concurrent rows do not share `$row` / `$result` mutations.
 * `$plan`, `$schema`, `$vars` (and other shared refs) remain shared by reference intentionally.
 */
function _cloneContextForRow($context: Partial<TContext>): Partial<TContext> {
	const cloned: Partial<TContext> = {
		...$context,
		$row: undefined,
		$result: undefined,
	}
	if ($context.$vars && typeof $context.$vars === "object") {
		cloned.$vars = cloneDeep($context.$vars)
	}
	return cloned
}

/** Stable key so rows with identical evaluated params share one HTTP batch. */
function _stableStringify(value: unknown): string {
	if (value === null || value === undefined) return String(value)
	if (Array.isArray(value)) return `[${value.map(_stableStringify).join(",")}]`
	if (typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>)
			.filter(([, v]) => v !== undefined)
			.sort(([a], [b]) => a.localeCompare(b))
		return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${_stableStringify(v)}`).join(",")}}`
	}
	return JSON.stringify(value)
}

function _batchKey(stepParams: U__plans_plan_run_Params): string {
	const { ai, task, params } = stepParams
	return createHash("sha1").update(_stableStringify({ ai, task, params })).digest("hex")
}

function _trackPending(aiTask: string, delta: number): void {
	try {
		AiDocker.AddPendingBatches(aiTask, delta)
		if (delta > 0) void AiDocker.ScaleForPending(aiTask).catch(() => undefined)
	} catch {
		// Scaling is best-effort; request execution must not depend on Docker availability.
	}
}

async function _prepareRow(
	row: TRow,
	stepParams: U__plans_plan__step_Params,
	$context: Partial<TContext>,
): Promise<TPreparedRow> {
	Assert.Var<U__plans_plan_run_Params>(
		stepParams,
		z_U__plans_plan_run_Params.safeParse(stepParams).success,
		`${STEP.RUN}: Wrong argument passed`,
	)

	Assert.Var<string>(row.__idx__, `${STEP.RUN}: data index is not defined`)
	Assert.Condition(row?.content, `${STEP.RUN}: content is not defined`)

	// reset $context
	$context.$row = row
	$context.$result = undefined

	const $__merged = merge({}, DEFAULT, stepParams) as U__plans_plan_run_Params
	const { input, output } = $__merged

	const $__fieldValue =
		RX_JS_CODE.exec(input) === null ? $context.$row?.[input] : PlaceHolder.EvaluateJsCode(input, new Sandbox($context))

	const $__stepParams = PlaceHolder.EvaluateJsCode<U__plans_plan_run_Params>(
		$__merged,
		new Sandbox($context),
	) as U__plans_plan_run_Params

	const { ai, task } = $__stepParams

	const aiTask = `${ai}-${task}`
	const aiEngine = AiEngine.AiEnginesInstance.get(aiTask)

	Assert.Var<IAiEngine>(aiEngine, aiEngine !== undefined, `${STEP.RUN}: AI Engine ${aiTask} not found`)
	Assert.Condition($__fieldValue !== undefined, `${STEP.RUN}: Input ${input} is not defined`)

	return {
		row,
		$context,
		args: {
			data: $__fieldValue,
			...$__stepParams,
		} as TAiArguments,
		output: $__stepParams.output,
		key: _batchKey($__stepParams),
		aiTask,
		engine: aiEngine,
	}
}

function _applyResult(prepared: TPreparedRow, aiResult: TAiOutput): TRow {
	const { row, $context, output } = prepared
	if (isEmpty(aiResult)) return row

	$context.$result = aiResult

	const $__output = PlaceHolder.EvaluateJsCode(output, new Sandbox($context))

	switch (true) {
		case isString($__output):
			row[$__output] = aiResult
			break

		case isObject($__output) && $__output !== null && $__output !== undefined:
			for (const [_outField, _inField] of Object.entries($__output)) {
				const $__value =
					RX_JS_CODE.exec(<string>_inField) === null
						? (aiResult as Record<string, TAny>)[_inField as string]
						: PlaceHolder.EvaluateJsCode(<string>_inField, new Sandbox($context))
				row[_outField] = $__value
			}
			break

		default:
			row[prepared.aiTask] = JsonUtils.SafeCopy(aiResult)
			break
	}
	return row
}

//
export async function Run(stepParams: U__plans_plan__step_Params, $context: Partial<TContext>): Promise<DataTable> {
	const _stepParam = merge({}, DEFAULT, stepParams) as U__plans_plan_run_Params

	Assert.Var<U__plans_plan_run_Params>(
		_stepParam,
		z_U__plans_plan_run_Params.safeParse(_stepParam).success,
		`${STEP.RUN}: Wrong argument passed`,
	)

	const { data: planData } = $context?.$plan as NonNullable<Record<string, unknown>>
	Assert.Var<DataTable>(planData, "Data is not initialized")

	const rows = await planData.Rows({ includeIndex: true })
	const preparedRows: TPreparedRow[] = []
	for (const row of rows) {
		preparedRows.push(await _prepareRow(row, _stepParam, _cloneContextForRow($context)))
	}

	const perf = getAiPerfConfig()
	const dispatchers = new Map<string, Promise<BoundedDispatcher>>()
	const _getDispatcher = (aiTask: string): Promise<BoundedDispatcher> => {
		let dispatcher = dispatchers.get(aiTask)
		if (!dispatcher) {
			dispatcher = getActiveInstanceCount(aiTask).then(
				(count) => new BoundedDispatcher(count * perf["max-inflight-per-instance"]),
			)
			dispatchers.set(aiTask, dispatcher)
		}
		return dispatcher
	}

	const groups = new Map<string, TPreparedRow[]>()
	for (const prepared of preparedRows) {
		const groupKey = `${prepared.aiTask}:${prepared.key}`
		const group = groups.get(groupKey)
		if (group) group.push(prepared)
		else groups.set(groupKey, [prepared])
	}

	const tasks: Promise<void>[] = []
	for (const [groupKey, items] of groups) {
		const first = items[0]!
		// table-level tasks score each row against the others: all rows go in one request
		const isTableTask = AI_TABLE_TASKS.has(first.aiTask)
		const chunkSize = isTableTask ? items.length : perf["batch-size"]
		for (let offset = 0; offset < items.length; offset += chunkSize) {
			const chunk = items.slice(offset, offset + chunkSize)
			tasks.push(
				(async () => {
					const dispatcher = await _getDispatcher(first.aiTask)
					let outputs: TAiOutput[]

					_trackPending(first.aiTask, chunk.length)
					try {
						outputs = await dispatcher.run(async () => {
							const batchEngine = first.engine as IAiEngine & {
								RunBatch?: (args: TAiArguments[]) => Promise<TAiOutput[]>
							}
							if (typeof batchEngine.RunBatch !== "function") throw new Error("RunBatch is unavailable")
							return batchEngine.RunBatch(chunk.map((item) => item.args))
						})
						if (outputs.length !== chunk.length) {
							throw new Error(
								`${STEP.RUN}: batch result length mismatch for ${groupKey}: expected ${chunk.length}, got ${outputs.length}`,
							)
						}
					} catch (error) {
						// a table-level result can't be computed row by row
						if (isTableTask) throw error
						// Fall back to one request per row so a single bad input cannot lose the batch.
						outputs = await Promise.all(chunk.map((item) => dispatcher.run(() => item.engine.Run(item.args))))
					} finally {
						_trackPending(first.aiTask, -chunk.length)
					}

					if (outputs.length !== chunk.length) {
						throw new Error(
							`${STEP.RUN}: result length mismatch for ${groupKey}: expected ${chunk.length}, got ${outputs.length}`,
						)
					}

					for (let i = 0; i < chunk.length; i++) {
						const item = chunk[i]!
						const updated = _applyResult(item, outputs[i] ?? null)
						await planData.RowUpdateByIndex(item.row.__idx__ as TUuidv7, updated)
					}
				})(),
			)
		}
	}

	await Promise.all(tasks)
	return planData.FieldsSet()
}

export async function _runRow(
	row: TRow,
	stepParams: U__plans_plan__step_Params,
	$context: Partial<TContext>,
): Promise<TRow> {
	const prepared = await _prepareRow(row, stepParams, $context)
	Assert.Condition(
		!AI_TABLE_TASKS.has(prepared.aiTask),
		`${STEP.RUN}: ${prepared.aiTask} works on all the rows of the step, 'scope: row' is not supported`,
	)
	const aiResult = await prepared.engine.Run(prepared.args)
	return _applyResult(prepared, aiResult)
}
