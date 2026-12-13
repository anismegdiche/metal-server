/**
 * Data (tabular / numeric) processing constants
 */

import { AI_ENGINE } from "../@consts"

/**
 * Available data tasks
 */
export enum DATA_TASK {
	/** Outlier rows of a column (Isolation Forest) — table-level */
	ANOMALY_DETECTION = "anomaly-detection",
	/** Time-series forecast of each row's series (Chronos) */
	FORECASTING = "forecasting",
	/** Semantic type of a column and of each value — table-level */
	COLUMN_TYPE_DETECTION = "column-type-detection",
}

/**
 * Tasks that need every row of the step in one request (the result of a row depends on the others):
 * the `run` step sends all rows in a single batch and they do not support `scope: row`.
 */
export const DATA_TABLE_TASKS: ReadonlySet<string> = new Set<string>([
	DATA_TASK.ANOMALY_DETECTION,
	DATA_TASK.COLUMN_TYPE_DETECTION,
])

/** `<engine>-<task>` keys of the table-level tasks */
export const AI_TABLE_TASKS: ReadonlySet<string> = new Set<string>(
	[...DATA_TABLE_TASKS].map((task) => `${AI_ENGINE.DATA}-${task}`),
)
