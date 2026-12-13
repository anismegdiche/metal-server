import { describe, expect, it } from "vitest"
import { type U__schedules, type U__schedules_schedule, z_U__schedules, z_U__schedules_schedule } from "../U__schedules"

describe("U__schedules schema validation", () => {
	describe("z_U__schedules_schedule", () => {
		it("should accept @start cron", () => {
			const result = z_U__schedules_schedule.parse({ plan: "myplan", cron: "@start" })
			expect(result).toEqual({ plan: "myplan", cron: "@start" })
		})

		it("should accept @daily", () => {
			const result = z_U__schedules_schedule.parse({ plan: "p", cron: "@daily" })
			expect(result.cron).toBe("@daily")
		})

		it("should accept standard cron expression", () => {
			const result = z_U__schedules_schedule.parse({ plan: "p", cron: "0 9 * * 1-5" })
			expect(result.cron).toBe("0 9 * * 1-5")
		})

		it("should accept @every expression", () => {
			const result = z_U__schedules_schedule.parse({ plan: "p", cron: "@every 5m" })
			expect(result.cron).toBe("@every 5m")
		})

		it("should reject missing plan", () => {
			expect(() => z_U__schedules_schedule.parse({ cron: "@start" })).toThrow()
		})

		it("should reject invalid cron", () => {
			expect(() => z_U__schedules_schedule.parse({ plan: "p", cron: "not-a-cron" })).toThrow()
		})
	})

	describe("z_U__schedules", () => {
		it("should accept a record", () => {
			const result = z_U__schedules.parse({ "sch-1": { plan: "p", cron: "@start" } })
			expect(result["sch-1"]).toBeDefined()
		})

		it("should accept empty object", () => {
			expect(z_U__schedules.parse({})).toEqual({})
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const s: U__schedules_schedule = { plan: "p", cron: "@start" }
			const all: U__schedules = {}
			expect(s).toBeDefined()
			expect(all).toBeDefined()
		})
	})
})