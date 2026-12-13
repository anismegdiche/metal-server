import { describe, expect, it } from "vitest"
import { type U__schemas, type U__schemas_schema, type U__schemas_schema_entities_entity, z_U__schemas, z_U__schemas_schema, z_U__schemas_schema_entities_entity } from "../U__schemas"

describe("U__schemas schema validation", () => {
	describe("z_U__schemas_schema_entities_entity", () => {
		it("should accept source+entity", () => {
			const result = z_U__schemas_schema_entities_entity.parse({ source: "src", entity: "ent" })
			expect(result).toEqual({ source: "src", entity: "ent" })
		})

		it("should reject missing fields", () => {
			expect(() => z_U__schemas_schema_entities_entity.parse({ source: "src" })).toThrow()
			expect(() => z_U__schemas_schema_entities_entity.parse({ entity: "ent" })).toThrow()
		})
	})

	describe("z_U__schemas_schema", () => {
		it("should accept schema with source and entities", () => {
			const result = z_U__schemas_schema.parse({
				source: "src",
				entities: { e1: { source: "src", entity: "e1" } },
			})
			expect(result.source).toBe("src")
			expect(result.entities).toBeDefined()
		})

		it("should accept schema with entities only (source optional)", () => {
			const result = z_U__schemas_schema.parse({
				entities: { e1: { source: "src", entity: "e1" } },
			})
			expect(result.entities).toBeDefined()
		})

		it("should accept schema with source only (entities optional)", () => {
			const result = z_U__schemas_schema.parse({ source: "src" })
			expect(result.source).toBe("src")
		})

		it("should accept anonymize and roles", () => {
			const result = z_U__schemas_schema.parse({ source: "src", anonymize: "field", roles: ["all"] })
			expect(result.anonymize).toBe("field")
			expect(result.roles).toEqual(["all"])
		})

		it("should reject schema with neither source nor entities", () => {
			expect(() => z_U__schemas_schema.parse({})).toThrow()
		})

		it("should reject anonymize/roles of wrong type", () => {
			expect(() => z_U__schemas_schema.parse({ source: "src", anonymize: 123 })).toThrow()
			expect(() => z_U__schemas_schema.parse({ source: "src", roles: "all" })).toThrow()
		})
	})

	describe("z_U__schemas", () => {
		it("should accept a record of schemas", () => {
			const result = z_U__schemas.parse({ fs: { source: "src-fs" } })
			expect(result).toEqual({ fs: { source: "src-fs" } })
		})

		it("should default to null", () => {
			expect(z_U__schemas.parse(undefined)).toBeNull()
		})

		it("should accept null", () => {
			expect(z_U__schemas.parse(null)).toBeNull()
		})

		it("should accept empty object", () => {
			expect(z_U__schemas.parse({})).toEqual({})
		})

		it("should reject invalid schema entries", () => {
			expect(() => z_U__schemas.parse({ fs: {} })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const e: U__schemas_schema_entities_entity = { source: "s", entity: "e" }
			const s: U__schemas_schema = { source: "s" }
			const all: U__schemas = null
			expect(e).toBeDefined()
			expect(s).toBeDefined()
			expect(all).toBeNull()
		})
	})
})