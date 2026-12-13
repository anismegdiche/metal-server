import { describe, expect, it } from "vitest"
import { type U__sources, type U__sources_source, z_U__sources, z_U__sources_source } from "../U__sources"

describe("U__sources schema validation", () => {
	describe("z_U__sources_source", () => {
		it("should accept a memory provider source", () => {
			const result = z_U__sources_source.parse({ provider: "memory" })
			expect(result.provider).toBe("memory")
		})

		it("should reject source without provider", () => {
			expect(() => z_U__sources_source.parse({})).toThrow()
		})

		it("should reject unknown provider", () => {
			expect(() => z_U__sources_source.parse({ provider: "nope" })).toThrow()
		})
	})

	describe("z_U__sources", () => {
		it("should accept a record of sources", () => {
			const result = z_U__sources.parse({ "src-mem": { provider: "memory" } })
			expect(result).not.toBeNull()
		})

		it("should default to null", () => {
			expect(z_U__sources.parse(undefined)).toBeNull()
		})

		it("should accept null", () => {
			expect(z_U__sources.parse(null)).toBeNull()
		})

		it("should accept empty object", () => {
			expect(z_U__sources.parse({})).toEqual({})
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const s: U__sources_source = { provider: "memory" } as U__sources_source
			const all: U__sources = null
			expect(s).toBeDefined()
			expect(all).toBeNull()
		})
	})
})