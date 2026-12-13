import { describe, expect, it } from "vitest"
import { AUTH_PROVIDER } from "../../@consts"
import { type U__server_authentication, z_U__server_authentication } from "../U__server_authentication"
import { z_U__server_authentication_demo } from "../U__server_authentication_demo"
import { z_U__server_authentication_local } from "../U__server_authentication_local"
import { z_U__server_authentication_oidc } from "../U__server_authentication_oidc"

describe("U__server_authentication schema validation", () => {
	describe("variants", () => {
		it("should parse local", () => {
			const result = z_U__server_authentication_local.parse({})
			expect(result.provider).toBe(AUTH_PROVIDER.LOCAL)
		})

		it("should parse demo", () => {
			const result = z_U__server_authentication_demo.parse({})
			expect(result.provider).toBe(AUTH_PROVIDER.DEMO)
		})

		it("should parse oidc with required fields", () => {
			const result = z_U__server_authentication_oidc.parse({
				provider: AUTH_PROVIDER.OIDC,
				issuer: "https://issuer",
				"client-id": "cid",
				"client-secret": "csecret",
			})
			expect(result.provider).toBe(AUTH_PROVIDER.OIDC)
			expect(result.issuer).toBe("https://issuer")
		})

		it("should reject oidc missing issuer", () => {
			expect(() => z_U__server_authentication_oidc.parse({ provider: AUTH_PROVIDER.OIDC, "client-id": "c", "client-secret": "s" })).toThrow()
		})
	})

	describe("z_U__server_authentication", () => {
		it("should default to local", () => {
			const result = z_U__server_authentication.parse(undefined)
			expect(result.provider).toBe(AUTH_PROVIDER.LOCAL)
		})

		it("should accept local with session options", () => {
			const result = z_U__server_authentication.parse({ provider: "local", "session-lifetime": 1000, "session-timeout": 500 })
			expect(result["session-lifetime"]).toBe(1000)
		})

		it("should enforce session-lifetime min 60", () => {
			expect(() => z_U__server_authentication.parse({ provider: "local", "session-lifetime": 10 })).toThrow()
		})

		it("should accept oidc variant", () => {
			const result = z_U__server_authentication.parse({
				provider: AUTH_PROVIDER.OIDC,
				issuer: "https://issuer",
				"client-id": "cid",
				"client-secret": "sec",
			})
			expect(result.provider).toBe(AUTH_PROVIDER.OIDC)
		})

		it("should reject unknown provider", () => {
			expect(() => z_U__server_authentication.parse({ provider: "unknown" })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer type", () => {
			const a: U__server_authentication = { provider: AUTH_PROVIDER.LOCAL } as U__server_authentication
			expect(a).toBeDefined()
		})
	})
})