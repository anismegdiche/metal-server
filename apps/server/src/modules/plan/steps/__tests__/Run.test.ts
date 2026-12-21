import { describe, expect, it, vi } from "vitest"
import { DataTable } from "../../../../types/DataTable"
import { AI_ENGINE } from "../../../ai-engine/@consts"
import { AiEngine } from "../../../ai-engine/AiEngine"
import { HttpErrorInternalServerError } from "../../../errors/HttpErrors"
import type { TContext } from "../../../sandbox/types/TContext"
import { STEP_STATUS } from "../../@consts"
import type { U__plans_plan_run_Params } from "../../types/U__plans_params"
import { _runRow, Run } from "../Run"

// Mock setup

// Test data setup
const myPlanEntity1 = new DataTable("myPlanEntity1", [
	{ name: "David", age: 28 },
	{ name: "Eve", age: 32 },
	{ name: "Frank", age: 36 },
	{ name: "Grace", age: 40 },
	{ name: "Henry", age: 44 },
])
await myPlanEntity1.RowsSet()

describe("Run", () => {
	beforeEach(() => {
		vi.clearAllMocks() // mockClear() on every mock
		vi.resetAllMocks() // mockReset() on every mock
		vi.restoreAllMocks() // mockRestore() on every spy

		// Reset myPlanEntity1.Rows to its original state
		myPlanEntity1.Rows = myPlanEntity1.constructor.prototype.Rows
	})

	it("should use default AI task name when output is not specified", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ result: "default output" }),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([{ __idx__: "row1", name: "David", age: 28, content: "Process data" }])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			task: "language-detection-xx",
		}

		await Run(stepParams, $context)

		expect(mockRowUpdateByIndex).toHaveBeenCalledWith(
			"row1",
			expect.objectContaining({
				__idx__: "row1",
				name: "David",
				age: 28,
				content: "Process data",
				"text-language-detection-xx": { result: "default output" },
			}),
		)
	})

	it("should execute AI engine with specified parameters", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ result: "AI response" }),
		}
		const mockMap = new Map()
		mockMap.set("text-default", mockAiEngine)
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockDT = new DataTable("mockDT")

		mockDT.Rows = vi.fn().mockResolvedValue([{ __idx__: "test-id", name: "David", age: 28, content: "Generate summary" }])

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: mockDT,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "summary",
			task: "sentiment-analysis-xx",
		}

		const result = await Run(stepParams, $context)
		expect(mockAiEngine.Run).toHaveBeenCalledWith({
			data: "David",
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "summary",
			task: "sentiment-analysis-xx",
		})
		expect(result).toBeInstanceOf(DataTable)
	})

	it("should throw error for invalid run parameters", async () => {
		// Reset all mocks to ensure isolation
		vi.restoreAllMocks()

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{}

		await expect(Run(stepParams, $context)).rejects.toThrow(HttpErrorInternalServerError)
	})

	it("should correctly add AI response as string output to row", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ sentiment: "positive", confidence: 0.95 }),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([
			{ __idx__: "row1", name: "David", age: 28, content: "Analyze sentiment" },
			{ __idx__: "row2", name: "Eve", age: 32, content: "Analyze sentiment" },
		])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "sentiment_result",
			task: "sentiment-analysis-xx",
		}

		await Run(stepParams, $context)

		expect(mockRowUpdateByIndex).toHaveBeenCalledTimes(2)
		expect(mockRowUpdateByIndex).toHaveBeenCalledWith(
			"row1",
			expect.objectContaining({
				__idx__: "row1",
				name: "David",
				age: 28,
				content: "Analyze sentiment",
				sentiment_result: { sentiment: "positive", confidence: 0.95 },
			}),
		)
		expect(mockRowUpdateByIndex).toHaveBeenCalledWith(
			"row2",
			expect.objectContaining({
				__idx__: "row2",
				name: "Eve",
				age: 32,
				content: "Analyze sentiment",
				sentiment_result: { sentiment: "positive", confidence: 0.95 },
			}),
		)
	})

	it("should correctly map AI response using object output configuration", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({
				sentiment: "positive",
				confidence: 0.95,
				analysis: "very positive tone",
			}),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi
			.fn()
			.mockResolvedValue([{ __idx__: "row1", name: "David", age: 28, content: "Analyze sentiment" }])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: {
				sentiment_score: "sentiment",
				confidence_level: "confidence",
			},
			task: "sentiment-analysis-xx",
		}

		await Run(stepParams, $context)

		expect(mockRowUpdateByIndex).toHaveBeenCalledWith(
			"row1",
			expect.objectContaining({
				__idx__: "row1",
				name: "David",
				age: 28,
				content: "Analyze sentiment",
				sentiment_score: "positive",
				confidence_level: 0.95,
			}),
		)
	})

	it("should return original row when AI response is empty", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({}),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		const originalRow = { __idx__: "row1", name: "David", age: 28, content: "Process data" }
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([originalRow])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "result",
			task: "language-detection-xx",
		}

		await Run(stepParams, $context)

		expect(mockRowUpdateByIndex).toHaveBeenCalledWith("row1", originalRow)
	})

	it("should handle JavaScript code evaluation in input", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ result: "processed" }),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([{ __idx__: "row1", name: "David", age: 28, content: "Process data" }])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: {
					index: undefined,
					command: undefined,
					params: undefined,
					status: STEP_STATUS.PENDING,
				},
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: ntal
			input: "${{ $row.name + ' - ' + $row.age }}",
			output: "result",
			task: "language-detection-xx",
		}

		await Run(stepParams, $context)

		expect(mockAiEngine.Run).toHaveBeenCalledWith({
			data: "David - 28",
			ai: AI_ENGINE.TEXT,
			input: "David - 28",
			output: "result",
			task: "language-detection-xx",
		})
	})

	it("should isolate $row per concurrent row during Run (Phase 1)", async () => {
		const seen: string[] = []
		const mockAiEngine = {
			Run: vi.fn().mockImplementation(async (args: { data: string }) => {
				seen.push(args.data)
				if (args.data === "a") {
					await new Promise((r) => setTimeout(r, 10))
				}
				return { result: args.data }
			}),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const dt = new DataTable("phase1dt")
		dt.Rows = vi.fn().mockResolvedValue([
			{ __idx__: "r1", name: "a", content: "x" },
			{ __idx__: "r2", name: "b", content: "x" },
		])
		const updates = new Map<string, unknown>()
		dt.RowUpdateByIndex = vi.fn().mockImplementation(async (idx: string, row: unknown) => {
			updates.set(idx, row)
		})
		dt.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "s",
			$plan: {
				name: "p",
				currentStep: { index: undefined, command: undefined, params: undefined, status: STEP_STATUS.PENDING },
				data: dt,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: intentional
			input: "${{ $row.name }}",
			output: "out",
			task: "language-detection-xx",
		}

		await Run(stepParams, $context)

		expect(seen.sort()).toEqual(["a", "b"])
		expect(updates.get("r1")).toMatchObject({ out: { result: "a" } })
		expect(updates.get("r2")).toMatchObject({ out: { result: "b" } })
	})

	it("batches rows with identical params into one RunBatch call", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ result: "single" }),
			RunBatch: vi.fn().mockResolvedValue([{ result: "batch-1" }, { result: "batch-2" }]),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([
			{ __idx__: "row1", name: "David", age: 28, content: "x" },
			{ __idx__: "row2", name: "Eve", age: 32, content: "x" },
		])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: { index: undefined, command: undefined, params: undefined, status: STEP_STATUS.PENDING },
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "out",
			task: "sentiment-analysis-xx",
		}

		await Run(stepParams, $context)

		expect(mockAiEngine.RunBatch).toHaveBeenCalledTimes(1)
		expect(mockAiEngine.RunBatch).toHaveBeenCalledWith([
			expect.objectContaining({ data: "David" }),
			expect.objectContaining({ data: "Eve" }),
		])
		expect(mockAiEngine.Run).not.toHaveBeenCalled()
		expect(mockRowUpdateByIndex).toHaveBeenCalledWith("row1", expect.objectContaining({ out: { result: "batch-1" } }))
		expect(mockRowUpdateByIndex).toHaveBeenCalledWith("row2", expect.objectContaining({ out: { result: "batch-2" } }))
	})

	it("falls back to per-row Run when RunBatch fails", async () => {
		const mockAiEngine = {
			Run: vi.fn().mockResolvedValue({ result: "single" }),
			RunBatch: vi.fn().mockRejectedValue(new Error("batch failed")),
		}
		vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

		const mockRowUpdateByIndex = vi.fn()
		myPlanEntity1.Rows = vi.fn().mockResolvedValue([{ __idx__: "row1", name: "David", age: 28, content: "x" }])
		myPlanEntity1.RowUpdateByIndex = mockRowUpdateByIndex
		myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

		const $context: Partial<TContext> = {
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: { index: undefined, command: undefined, params: undefined, status: STEP_STATUS.PENDING },
				data: myPlanEntity1,
			},
			$vars: {},
		}

		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.TEXT,
			input: "name",
			output: "out",
			task: "sentiment-analysis-xx",
		}

		await Run(stepParams, $context)

		expect(mockAiEngine.RunBatch).toHaveBeenCalled()
		expect(mockAiEngine.Run).toHaveBeenCalledWith(expect.objectContaining({ data: "David" }))
		expect(mockRowUpdateByIndex).toHaveBeenCalledWith("row1", expect.objectContaining({ out: { result: "single" } }))
	})

	describe("table-level tasks", () => {
		const context = (): Partial<TContext> => ({
			$schema: "mySchema",
			$plan: {
				name: "myPlan",
				currentStep: { index: undefined, command: undefined, params: undefined, status: STEP_STATUS.PENDING },
				data: myPlanEntity1,
			},
			$vars: {},
		})
		const rows = Array.from({ length: 50 }, (_, i) => ({ __idx__: `row${i}`, amount: i, content: "x" }))
		const stepParams = <U__plans_plan_run_Params>{
			ai: AI_ENGINE.DATA,
			input: "amount",
			output: "out",
			task: "anomaly-detection",
		}

		it("sends every row in one RunBatch call, beyond the batch size", async () => {
			const mockAiEngine = {
				Run: vi.fn(),
				RunBatch: vi.fn().mockImplementation(async (list: unknown[]) => list.map(() => ({ anomaly: { outlier: false } }))),
			}
			vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)
			myPlanEntity1.Rows = vi.fn().mockResolvedValue(rows.map((r) => ({ ...r })))
			myPlanEntity1.RowUpdateByIndex = vi.fn()
			myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

			await Run(stepParams, context())

			expect(mockAiEngine.RunBatch).toHaveBeenCalledTimes(1)
			expect(mockAiEngine.RunBatch.mock.calls[0]?.[0]).toHaveLength(50)
			expect(myPlanEntity1.RowUpdateByIndex).toHaveBeenCalledTimes(50)
		})

		it("does not fall back to per-row Run when the batch fails", async () => {
			const mockAiEngine = {
				Run: vi.fn(),
				RunBatch: vi.fn().mockRejectedValue(new Error("batch failed")),
			}
			vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)
			myPlanEntity1.Rows = vi.fn().mockResolvedValue(rows.slice(0, 3).map((r) => ({ ...r })))
			myPlanEntity1.RowUpdateByIndex = vi.fn()
			myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

			await expect(Run(stepParams, context())).rejects.toThrow("batch failed")
			expect(mockAiEngine.Run).not.toHaveBeenCalled()
		})

		it("rejects scope: row", async () => {
			const mockAiEngine = { Run: vi.fn(), RunBatch: vi.fn() }
			vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)

			await expect(_runRow({ ...rows[0] } as any, stepParams, context())).rejects.toThrow(/scope: row/)
			expect(mockAiEngine.Run).not.toHaveBeenCalled()
		})

		it("forecasting (row-level) is still chunked by batch size", async () => {
			const mockAiEngine = {
				Run: vi.fn(),
				RunBatch: vi.fn().mockImplementation(async (list: unknown[]) => list.map(() => ({ forecast: {} }))),
			}
			vi.spyOn(AiEngine.AiEnginesInstance, "get").mockReturnValue(mockAiEngine as any)
			myPlanEntity1.Rows = vi.fn().mockResolvedValue(rows.map((r) => ({ ...r, amount: [1, 2, 3] })))
			myPlanEntity1.RowUpdateByIndex = vi.fn()
			myPlanEntity1.FieldsSet = vi.fn().mockResolvedValue(undefined)

			await Run(<U__plans_plan_run_Params>{ ...stepParams, task: "forecasting", params: { horizon: 2 } }, context())

			expect(mockAiEngine.RunBatch.mock.calls.length).toBeGreaterThan(1)
		})
	})
})
