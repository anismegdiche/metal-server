import { describe, expect, it } from "vitest"
import { DataTable } from "../../../../types/DataTable"
import { HTTP_STATUS_CODE } from "../../../core/@consts"
import { type TSchemaResponse, z_TSchemaResponse } from "../TSchemaResponse"

describe("TSchemaResponse schema validation", () => {
	it("should accept valid response", () => {
		const dt = new DataTable("t")
		const result = z_TSchemaResponse.parse({ schema: "s", entity: "e", status: HTTP_STATUS_CODE.OK, data: dt })
		expect(result.schema).toBe("s")
		expect(result.entity).toBe("e")
		expect(result.data).toBe(dt)
	})

	it("should accept missing entity", () => {
		const dt = new DataTable("t")
		const result = z_TSchemaResponse.parse({ schema: "s", status: HTTP_STATUS_CODE.OK, data: dt })
		expect(result.entity).toBeUndefined()
	})

	it("should reject wrong status", () => {
		const dt = new DataTable("t")
		expect(() => z_TSchemaResponse.parse({ schema: "s", status: 404, data: dt })).toThrow()
	})

	it("should reject non-DataTable data", () => {
		expect(() => z_TSchemaResponse.parse({ schema: "s", status: HTTP_STATUS_CODE.OK, data: {} })).toThrow()
	})

	it("should reject missing data", () => {
		expect(() => z_TSchemaResponse.parse({ schema: "s", status: HTTP_STATUS_CODE.OK })).toThrow()
	})

	describe("Type inference", () => {
		it("infers type", () => {
			const dt = new DataTable("t")
			const r: TSchemaResponse = { schema: "s", status: HTTP_STATUS_CODE.OK, data: dt }
			expect(r).toBeDefined()
		})
	})
})