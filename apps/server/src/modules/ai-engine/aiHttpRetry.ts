//

import { Logger } from "@metal/logger"
import axios, { type AxiosError } from "axios"
import { Utils } from "../../utils/Utils"

export type TPostRetryOpts = {
	maxAttempts: number
	baseMs: number
	maxMs: number
	requestTimeoutMs: number
}

export function isRetryableHttpError(e: unknown): boolean {
	const ax = e as AxiosError
	if (!ax?.response) {
		// network / timeout style errors
		return true
	}
	const code = ax.response.status
	if (code === 429 || code === 503) return true
	return false
}

export function parseRetryAfterMs(e: unknown): number | null {
	const ax = e as AxiosError
	const ra = ax?.response?.headers?.["retry-after"]
	if (ra == null) return null
	const sec = Number.parseInt(String(ra), 10)
	if (!Number.isNaN(sec) && sec >= 0) return sec * 1000
	return null
}

export async function postWithRetry<T>(fn: () => Promise<T>, opts: TPostRetryOpts, label: string): Promise<T> {
	for (let attempt = 1; ; attempt++) {
		try {
			return await fn()
		} catch (e) {
			const ax = e as AxiosError
			const status = ax?.response?.status
			if (!isRetryableHttpError(e) || attempt >= opts.maxAttempts) {
				throw e
			}
			const ra = parseRetryAfterMs(e)
			const backoff = Math.min(opts.maxMs, opts.baseMs * 2 ** (attempt - 1))
			const jitter = (0.5 + Math.random() / 2) * (ra ?? backoff)
			Logger.Warn(
				`${label} retryable failure (status=${String(status)}) attempt=${attempt}/${opts.maxAttempts}, sleep ${Math.round(jitter)}ms`,
			)
			await Utils.Sleep(Math.round(jitter))
		}
	}
}
