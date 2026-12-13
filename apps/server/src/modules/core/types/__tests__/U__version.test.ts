import { describe, expect, it } from "vitest"
import { type U__version, z_U__version } from "../U__version"

describe("U__version schema validation", () => {
	describe("z_U__version", () => {
		it("should accept the literal version '0.5'", () => {
			const result = z_U__version.parse("0.5")
			expect(result).toBe("0.5")
		})

		it("should default to '0.5' when parsed with undefined", () => {
			const result = z_U__version.parse(undefined)
			expect(result).toBe("0.5")
		})

		it("should reject other version strings", () => {
			expect(() => z_U__version.parse("0.4")).toThrow()
			expect(() => z_U__version.parse("1.0")).toThrow()
			expect(() => z_U__version.parse("")).toThrow()
		})

		it("should reject non-string values", () => {
			expect(() => z_U__version.parse(0.5)).toThrow()
			expect(() => z_U__version.parse(null)).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer U__version type", () => {
			const v: U__version = "0.5"
			expect(v).toBe("0.5")
		})
	})
})