import { describe, expect, it, vi } from "vitest"
import { isRetryableHttpError, postWithRetry } from "../aiHttpRetry"

vi.mock("../../utils/Utils", () => ({
	Utils: {
		Sleep: vi.fn().mockResolvedValue(undefined),
	},
}))

describe("aiHttpRetry", () => {
	it("retries retryable HTTP errors until success", async () => {
		const fn = vi
			.fn()
			.mockRejectedValueOnce({ response: { status: 429, headers: {} } })
			.mockResolvedValueOnce("ok")

		await expect(
			postWithRetry(fn, { maxAttempts: 3, baseMs: 1, maxMs: 2, requestTimeoutMs: 1000 }, "test"),
		).resolves.toBe("ok")
		expect(fn).toHaveBeenCalledTimes(2)
	})

	it("does not retry non-retryable 400 responses", async () => {
		const err = { response: { status: 400, headers: {} } }
		const fn = vi.fn().mockRejectedValue(err)

		await expect(postWithRetry(fn, { maxAttempts: 3, baseMs: 1, maxMs: 2, requestTimeoutMs: 1000 }, "test")).rejects.toBe(
			err,
		)
		expect(fn).toHaveBeenCalledTimes(1)
	})

	it("throws after the configured number of attempts", async () => {
		const err = { response: { status: 503, headers: {} } }
		const fn = vi.fn().mockRejectedValue(err)

		await expect(postWithRetry(fn, { maxAttempts: 2, baseMs: 1, maxMs: 2, requestTimeoutMs: 1000 }, "test")).rejects.toBe(
			err,
		)
		expect(fn).toHaveBeenCalledTimes(2)
	})

	it("classifies network errors as retryable", () => {
		expect(isRetryableHttpError(new Error("network"))).toBe(true)
	})
})
