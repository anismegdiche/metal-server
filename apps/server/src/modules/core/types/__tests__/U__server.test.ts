import { describe, expect, it } from "vitest"
import { VERBOSITY_LEVEL } from "@metal/logger"
import { type U__server, type U__server_ai_engines, type U__server_ai_engines_cors, type U__server_endpoints, type U__server_response_rate, z_U__server, z_U__server_ai_engines, z_U__server_ai_engines_cors, z_U__server_endpoints, z_U__server_response_rate } from "../U__server"
import { z_U__sources_source } from "../U__sources"

describe("U__server schema validation", () => {
	describe("z_U__server_ai_engines_cors", () => {
		it("should apply defaults", () => {
			const result = z_U__server_ai_engines_cors.parse({})
			expect(result["allowed-origins"]).toBe("*")
			expect(result["allowed-methods"]).toBe("GET,POST,OPTIONS")
			expect(result["allowed-headers"]).toBe("Origin, X-Requested-With, Content-Type, Accept, Authorization")
		})

		it("should accept overrides", () => {
			const result = z_U__server_ai_engines_cors.parse({ "allowed-origins": "https://example.com" })
			expect(result["allowed-origins"]).toBe("https://example.com")
		})
	})

	describe("z_U__server_ai_engines", () => {
		it("should apply defaults for empty object", () => {
			const result = z_U__server_ai_engines.parse({})
			expect(result["build-batch-size"]).toBe(5)
			expect(result["engines-url"]).toBe("http://127.0.0.1:5000")
			expect(result.timeout).toBe(60000)
			expect(result.sleep).toBe(5000)
			expect(result.cpu).toBe(4)
			expect(result.memory).toBe(2)
			expect(result["batch-size"]).toBe(32)
		})

		it("should reject out-of-range build-batch-size", () => {
			expect(() => z_U__server_ai_engines.parse({ "build-batch-size": 0 })).toThrow()
			expect(() => z_U__server_ai_engines.parse({ "build-batch-size": 11 })).toThrow()
		})

		it("should reject invalid engines-url", () => {
			expect(() => z_U__server_ai_engines.parse({ "engines-url": "not-a-url" })).toThrow()
		})
	})

	describe("z_U__server_endpoints", () => {
		it("should default enable-mcp to false", () => {
			const result = z_U__server_endpoints.parse({})
			expect(result["enable-mcp"]).toBe(false)
		})

		it("should accept enable-mcp true", () => {
			const result = z_U__server_endpoints.parse({ "enable-mcp": true })
			expect(result["enable-mcp"]).toBe(true)
		})
	})

	describe("z_U__server_response_rate", () => {
		it("should apply defaults", () => {
			const result = z_U__server_response_rate.parse({})
			expect(result.windowMs).toBe(60000)
			expect(result.max).toBe(600)
			expect(result.message).toBe("Too many requests from this IP, please try again later")
		})
	})

	describe("z_U__server", () => {
		it("should parse minimal server with authentication", () => {
			const result = z_U__server.parse({ authentication: { provider: "local" } })
			expect(result.port).toBe(3000)
			expect(result.timezone).toBe("UTC")
			expect(result["response-chunk"]).toBe(false)
			expect(result["response-compression"]).toBe(true)
		})

		it("should accept verbosity as enum", () => {
			const result = z_U__server.parse({ authentication: { provider: "local" }, verbosity: VERBOSITY_LEVEL.DEBUG })
			expect(result.verbosity).toBe(VERBOSITY_LEVEL.DEBUG)
		})

		it("should accept port override", () => {
			const result = z_U__server.parse({ authentication: { provider: "local" }, port: 8080 })
			expect(result.port).toBe(8080)
		})

		it("should default authentication when missing", () => {
			const result = z_U__server.parse({})
			expect(result.authentication.provider).toBe("local")
		})

		it("should accept cache as source", () => {
			const result = z_U__server.parse({
				authentication: { provider: "local" },
				cache: { provider: "memory" },
			})
			expect(result.cache).toBeDefined()
		})

		it("should accept ai-engines override", () => {
			const result = z_U__server.parse({
				authentication: { provider: "local" },
				"ai-engines": { cpu: 8 },
			})
			expect(result["ai-engines"]?.cpu).toBe(8)
		})

		it("should accept endpoints override", () => {
			const result = z_U__server.parse({
				authentication: { provider: "local" },
				endpoints: { "enable-mcp": true },
			})
			expect(result.endpoints?.["enable-mcp"]).toBe(true)
		})

		it("should reject invalid port", () => {
			expect(() => z_U__server.parse({ authentication: { provider: "local" }, port: 0 })).toThrow()
			expect(() => z_U__server.parse({ authentication: { provider: "local" }, port: 70000 })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const s: U__server = { authentication: { provider: "local", "default-role": undefined } } as U__server
			const c: U__server_ai_engines_cors = {}
			const a: U__server_ai_engines = {}
			const e: U__server_endpoints = {}
			const r: U__server_response_rate = {}
			expect(s).toBeDefined()
			expect(c).toBeDefined()
			expect(a).toBeDefined()
			expect(e).toBeDefined()
			expect(r).toBeDefined()
		})
	})
})