import { describe, expect, it } from "vitest"
import {
	MCP_ACTION,
	MCP_ARGUMENT_TYPE,
	type U__mcp,
	type U__mcp_tool,
	z_U__mcp,
	z_U__mcp_tool,
	z_U__mcp_tool_parameter,
} from "../U__mcp"

describe("U__mcp schema validation", () => {
	describe("z_U__mcp_tool_parameter", () => {
		it("should accept scalar parameter", () => {
			const result = z_U__mcp_tool_parameter.parse({ type: "string", required: true })
			expect(result.type).toBe("string")
		})

		it("should accept json parameter", () => {
			const result = z_U__mcp_tool_parameter.parse({ type: "json" })
			expect(result.type).toBe("json")
		})

		it("should accept array parameter with items", () => {
			const result = z_U__mcp_tool_parameter.parse({ type: "array", items: { type: "string" } })
			expect(result.type).toBe("array")
		})

		it("should accept structure parameter with properties", () => {
			const result = z_U__mcp_tool_parameter.parse({
				type: "structure",
				properties: { name: { type: "string", required: true } },
			})
			expect(result.type).toBe("structure")
		})

		it("should reject unknown type", () => {
			expect(() => z_U__mcp_tool_parameter.parse({ type: "foo" })).toThrow()
		})
	})

	describe("z_U__mcp_tool", () => {
		it("should accept crud tool", () => {
			const result = z_U__mcp_tool.parse({ schema: "fs", entity: "img", action: "read" })
			expect(result.schema).toBe("fs")
			expect(result).toMatchObject({ entity: "img" })
		})

		it("should accept list tool", () => {
			const result = z_U__mcp_tool.parse({ schema: "fs", action: "list" })
			expect(result.action).toBe("list")
		})

		it("should default limit to 10", () => {
			const result = z_U__mcp_tool.parse({ schema: "fs", entity: "img", action: "read" })
			expect(result.limit).toBe(10)
		})

		it("should reject missing schema", () => {
			expect(() => z_U__mcp_tool.parse({ entity: "img", action: "read" })).toThrow()
		})
	})

	describe("z_U__mcp", () => {
		it("should accept tools record", () => {
			const result = z_U__mcp.parse({
				tools: { get_images: { schema: "fs", entity: "img", action: "read" } },
			})
			expect(result.tools).toBeDefined()
		})

		it("should default tools to empty object", () => {
			const result = z_U__mcp.parse({})
			expect(result.tools).toEqual({})
		})

		it("should accept hide-sensitive-data", () => {
			const result = z_U__mcp.parse({ "hide-sensitive-data": ["password"] })
			expect(result["hide-sensitive-data"]).toEqual(["password"])
		})

		it("should reject extra keys (strict)", () => {
			expect(() => z_U__mcp.parse({ foo: "bar" })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const t: U__mcp_tool = { schema: "fs", entity: "img", action: "read" } as U__mcp_tool
			const m: U__mcp = { tools: {} }
			expect(t).toBeDefined()
			expect(m).toBeDefined()
		})
	})

	describe("Enums", () => {
		it("should expose MCP_ARGUMENT_TYPE values", () => {
			expect(MCP_ARGUMENT_TYPE.STRING).toBe("string")
		})
		it("should expose MCP_ACTION values", () => {
			expect(MCP_ACTION.READ).toBe("read")
		})
	})
})
