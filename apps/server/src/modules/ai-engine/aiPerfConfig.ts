//
import { ConfigManager } from "../core/ConfigManager"
import type { U__server_ai_engines } from "../core/types/U__server"

//
export const AI_PERF_DEFAULTS = {
	"batch-size": 32,
	"max-inflight-per-instance": 1,
	"retry-max-attempts": 5,
	"retry-base-ms": 200,
	"retry-max-ms": 5000,
	"request-timeout": 120000,
} as const

export type T_AiPerfConfig = {
	[K in keyof typeof AI_PERF_DEFAULTS]: number
}

/**
 * Optional AI performance settings. Reading them must never make a plan step fail
 * when ConfigManager has not been initialized (unit tests, scripts, early boot).
 */
export function getAiPerfConfig(): T_AiPerfConfig {
	try {
		const cfg = ConfigManager.Get<Partial<U__server_ai_engines>>("server.ai-engines") ?? {}
		return {
			"batch-size": cfg["batch-size"] ?? AI_PERF_DEFAULTS["batch-size"],
			"max-inflight-per-instance": cfg["max-inflight-per-instance"] ?? AI_PERF_DEFAULTS["max-inflight-per-instance"],
			"retry-max-attempts": cfg["retry-max-attempts"] ?? AI_PERF_DEFAULTS["retry-max-attempts"],
			"retry-base-ms": cfg["retry-base-ms"] ?? AI_PERF_DEFAULTS["retry-base-ms"],
			"retry-max-ms": cfg["retry-max-ms"] ?? AI_PERF_DEFAULTS["retry-max-ms"],
			"request-timeout": cfg["request-timeout"] ?? AI_PERF_DEFAULTS["request-timeout"],
		}
	} catch {
		return { ...AI_PERF_DEFAULTS }
	}
}
