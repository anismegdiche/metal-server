import { describe, expect, it } from "vitest"
import { z_U_config } from "../../../core/types/U_config"
import { ParsePlanIssues, PlanName, PlanValidationMessage } from "../PlanIssueExtractor"

function parseIssues(plans: unknown, version = "0.5") {
	const result = z_U_config.safeParse({ version, sources: {}, plans })
	if (result.success) {
		throw new Error("expected config to be invalid")
	}
	return result.error.issues
}

describe("PlanIssueExtractor", () => {
	describe("ParsePlanIssues", () => {
		it("should surface the failing field with an actionable reason for a nested union", () => {
			const issues = parseIssues({
				"order-countries": {
					steps: [{ select: { schema: "S", entity: "E", fields: [{ bad: "x" }] } }],
				},
			})
			const result = ParsePlanIssues(issues)
			expect(result).toEqual([
				{
					stepIndex: 0,
					stepKey: "select",
					field: "fields",
					message: "fields must be a comma separated list of field names",
				},
			])
		})

		it("should recover nested object fields like 'to.entity' for sync steps", () => {
			const issues = parseIssues({
				pipes: {
					steps: [{ sync: { from: { schema: "SRC", entity: "A" }, to: { schema: "DST" } } }],
				},
			})
			const result = ParsePlanIssues(issues)
			const fields = result.map((issue) => issue.field)
			expect(fields).toContain("to.entity")
			expect(result.every((issue) => issue.stepKey === "sync")).toBe(true)
		})

		it("should report both broken steps with correct indexes", () => {
			const issues = parseIssues({
				copy: {
					steps: [{ select: { fields: [1] } }, { sort: { sort: [] } }],
				},
			})
			const result = ParsePlanIssues(issues)
			expect(result.map((issue) => issue.stepIndex)).toEqual([0, 1])
			expect(result.map((issue) => issue.stepKey)).toEqual(["select", "sort"])
		})

		it("should not fabricate issues when a plan is valid", () => {
			const result = z_U_config.safeParse({
				version: "0.5",
				sources: {},
				plans: { ok: { steps: [{ insert: { schema: "X", entity: "Y" } }] } },
			})
			expect(result.success).toBe(true)
			expect(ParsePlanIssues([])).toEqual([])
		})

		it("should return no plan issues when the failure is outside steps", () => {
			const issues = parseIssues({}, "not-a-version")
			expect(ParsePlanIssues(issues)).toEqual([])
		})
	})

	describe("PlanName", () => {
		it("should extract the offending plan name", () => {
			const issues = parseIssues({
				pipes: { steps: [{ sync: { from: { schema: "SRC", entity: "A" }, to: { schema: "DST" } } }] },
			})
			expect(PlanName(issues)).toBe("pipes")
		})

		it("should be empty when nothing points at a plan", () => {
			const body = { version: "bad", sources: {} } as never
			const result = z_U_config.safeParse(body)
			if (result.success) throw new Error("expected invalid")
			expect(PlanName(result.error.issues)).toBe("")
		})
	})

	describe("PlanValidationMessage", () => {
		it("should build a step-aware, user-friendly message", () => {
			const issues = parseIssues({
				"order-countries": {
					steps: [{ select: { schema: "S", entity: "E", fields: [{ bad: "x" }] } }],
				},
			})
			expect(PlanValidationMessage(issues)).toContain("Plan 'order-countries' could not be saved")
			expect(PlanValidationMessage(issues)).toContain("step 1 (select): 'fields'")
		})

		it("should fall back to plain messages when the failure is not step-related", () => {
			const issues = parseIssues({}, "not-a-version")
			expect(PlanValidationMessage(issues)).toContain("Plan could not be saved")
			expect(PlanValidationMessage(issues)).not.toContain("step ")
		})
	})
})
