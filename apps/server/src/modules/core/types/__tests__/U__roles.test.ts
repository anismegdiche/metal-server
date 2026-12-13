import { describe, expect, it } from "vitest"
import { type U__roles, z_U__roles } from "../U__roles"
import { z_U__roles_role_permissions } from "../../../auth/types/U__roles_role_permissions"

describe("U__roles schema validation", () => {
	describe("z_U__roles_role_permissions", () => {
		it("should accept null", () => {
			expect(z_U__roles_role_permissions.parse(null)).toBeNull()
		})

		it("should accept valid permission strings", () => {
			expect(z_U__roles_role_permissions.parse("r")).toBe("r")
			expect(z_U__roles_role_permissions.parse("crudl")).toBe("crudl")
			expect(z_U__roles_role_permissions.parse("a")).toBe("a")
			expect(z_U__roles_role_permissions.parse("lacrud")).toBe("lacrud")
		})

		it("should reject empty string", () => {
			expect(() => z_U__roles_role_permissions.parse("")).toThrow()
		})

		it("should reject strings longer than 6", () => {
			expect(() => z_U__roles_role_permissions.parse("crudlaa")).toThrow()
		})

		it("should reject duplicate permission chars", () => {
			expect(() => z_U__roles_role_permissions.parse("rr")).toThrow()
			expect(() => z_U__roles_role_permissions.parse("rclr")).toThrow()
		})

		it("should reject invalid permission chars", () => {
			expect(() => z_U__roles_role_permissions.parse("xyz")).toThrow()
			expect(() => z_U__roles_role_permissions.parse("r1")).toThrow()
		})
	})

	describe("z_U__roles", () => {
		it("should accept a roles record", () => {
			const result = z_U__roles.parse({ all: "lacrud", reader: "r" })
			expect(result).toEqual({ all: "lacrud", reader: "r" })
		})

		it("should accept empty object", () => {
			expect(z_U__roles.parse({})).toEqual({})
		})

		it("should accept null permission values", () => {
			const result = z_U__roles.parse({ disabled: null })
			expect(result).toEqual({ disabled: null })
		})

		it("should reject non-object", () => {
			expect(() => z_U__roles.parse(null)).toThrow()
			expect(() => z_U__roles.parse("string")).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer U__roles type", () => {
			const r: U__roles = { all: "lacrud" }
			expect(r).toBeDefined()
		})
	})
})