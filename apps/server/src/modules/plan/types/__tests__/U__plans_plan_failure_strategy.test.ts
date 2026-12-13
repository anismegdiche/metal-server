import { describe, expect, it } from "vitest"
import { PLAN_FAILURE_STRATEGY } from "../../@consts"
import { type U__failure_strategy_Params, z_U__failure_strategy_Params } from "../U__plans_plan_failure_strategy"

describe("U__plans_plan_failure_strategy schema validation", () => {
	describe("z_U__failure_strategy_Params", () => {
		it("should accept data", () => {
			expect(z_U__failure_strategy_Params.parse(PLAN_FAILURE_STRATEGY.DATA)).toBe(PLAN_FAILURE_STRATEGY.DATA)
		})

		it("should accept data-errors", () => {
			expect(z_U__failure_strategy_Params.parse(PLAN_FAILURE_STRATEGY.DATA_ERRORS)).toBe(PLAN_FAILURE_STRATEGY.DATA_ERRORS)
		})

		it("should accept throw", () => {
			expect(z_U__failure_strategy_Params.parse(PLAN_FAILURE_STRATEGY.THROW)).toBe(PLAN_FAILURE_STRATEGY.THROW)
		})

		it("should reject invalid strategy", () => {
			expect(() => z_U__failure_strategy_Params.parse("invalid")).toThrow()
		})

		it("should reject non-string", () => {
			expect(() => z_U__failure_strategy_Params.parse(123)).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer type", () => {
			const v: U__failure_strategy_Params = PLAN_FAILURE_STRATEGY.THROW
			expect(v).toBeDefined()
		})
	})
})