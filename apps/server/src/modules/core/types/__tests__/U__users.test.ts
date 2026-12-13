import { describe, expect, it } from "vitest"
import { type U__users, type U__users_user, z_U__users, z_U__users_user } from "../U__users"

describe("U__users schema validation", () => {
	describe("z_U__users_user", () => {
		it("should accept minimal user with string password", () => {
			const result = z_U__users_user.parse({ password: "secret" })
			expect(result).toEqual({ password: "secret" })
		})

		it("should accept numeric password", () => {
			const result = z_U__users_user.parse({ password: 12345 })
			expect(result).toEqual({ password: 12345 })
		})

		it("should accept optional secret and roles", () => {
			const result = z_U__users_user.parse({ password: "p", secret: "s", roles: ["all"] })
			expect(result).toEqual({ password: "p", secret: "s", roles: ["all"] })
		})

		it("should reject missing password", () => {
			expect(() => z_U__users_user.parse({})).toThrow()
			expect(() => z_U__users_user.parse({ roles: ["all"] })).toThrow()
		})
	})

	describe("z_U__users", () => {
		it("should accept a users record", () => {
			const result = z_U__users.parse({ admin: { password: "p", roles: ["all"] } })
			expect(result).toEqual({ admin: { password: "p", roles: ["all"] } })
		})

		it("should default to null", () => {
			expect(z_U__users.parse(undefined)).toBeNull()
		})

		it("should accept null", () => {
			expect(z_U__users.parse(null)).toBeNull()
		})

		it("should accept empty object", () => {
			expect(z_U__users.parse({})).toEqual({})
		})

		it("should reject invalid user entries", () => {
			expect(() => z_U__users.parse({ admin: { roles: ["all"] } })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const u: U__users_user = { password: "p" }
			const us: U__users = null
			expect(u).toBeDefined()
			expect(us).toBeNull()
		})
	})
})