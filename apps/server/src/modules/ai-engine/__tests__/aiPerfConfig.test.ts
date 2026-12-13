import { describe, expect, it } from "vitest"
import { AI_PERF_DEFAULTS, getAiPerfConfig } from "../aiPerfConfig"

describe("aiPerfConfig", () => {
	it("returns defaults when ConfigManager is not initialized", () => {
		expect(getAiPerfConfig()).toEqual(AI_PERF_DEFAULTS)
	})
})
