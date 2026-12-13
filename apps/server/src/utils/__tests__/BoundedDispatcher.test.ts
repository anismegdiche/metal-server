import { describe, expect, it } from "vitest"
import { BoundedDispatcher } from "../BoundedDispatcher"

describe("BoundedDispatcher", () => {
	it("limits concurrent execution and reports pending work", async () => {
		const dispatcher = new BoundedDispatcher(2)
		let active = 0
		let maxActive = 0

		const task = (value: number) =>
			dispatcher.run(async () => {
				active += 1
				maxActive = Math.max(maxActive, active)
				await new Promise((resolve) => setTimeout(resolve, 20))
				active -= 1
				return value
			})

		const results = await Promise.all([task(1), task(2), task(3), task(4)])
		expect(results.sort()).toEqual([1, 2, 3, 4])
		expect(maxActive).toBe(2)
		expect(dispatcher.getPending()).toBe(0)
	})

	it("propagates errors without leaking pending count", async () => {
		const dispatcher = new BoundedDispatcher(1)
		await expect(
			dispatcher.run(async () => {
				throw new Error("boom")
			}),
		).rejects.toThrow("boom")
		expect(dispatcher.getPending()).toBe(0)
	})
})
