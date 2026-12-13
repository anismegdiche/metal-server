import { describe, expect, it } from "vitest"
import { DT_SYS_FIELDS, SORT_ORDER } from "../DataTableTypes"
import { type TOrderBy, type TRow, z_SORT_ORDER, z_TOrderBy, z_TRow } from "../DataTableTypes"

describe("DataTableTypes schema validation", () => {
	describe("z_SORT_ORDER", () => {
		it("accepts asc/desc", () => {
			expect(z_SORT_ORDER.parse(SORT_ORDER.ASC)).toBe("asc")
			expect(z_SORT_ORDER.parse("desc")).toBe("desc")
		})
		it("rejects other", () => {
			expect(() => z_SORT_ORDER.parse("up")).toThrow()
		})
	})

	describe("z_TOrderBy", () => {
		it("accepts mapping", () => {
			const r = z_TOrderBy.parse({ name: "asc", age: "desc" })
			expect(r).toEqual({ name: "asc", age: "desc" })
		})
		it("accepts null values", () => {
			const r = z_TOrderBy.parse({ name: null })
			expect(r).toEqual({ name: null })
		})
		it("rejects invalid direction", () => {
			expect(() => z_TOrderBy.parse({ name: "up" })).toThrow()
		})
	})

	describe("z_TRow", () => {
		it("accepts empty object", () => {
			expect(() => z_TRow.parse({})).not.toThrow()
		})
		it("accepts row with sys fields", () => {
			const r = z_TRow.parse({ [DT_SYS_FIELDS.seq]: 1, foo: "bar" })
			expect((r as any).foo).toBe("bar")
		})
		it("rejects wrong seq type", () => {
			expect(() => z_TRow.parse({ [DT_SYS_FIELDS.seq]: "x" })).toThrow()
		})
	})

	describe("Enums", () => {
		it("SORT_ORDER values", () => {
			expect(SORT_ORDER.ASC).toBe("asc")
			expect(SORT_ORDER.DESC).toBe("desc")
		})
		it("DT_SYS_FIELDS", () => {
			expect(DT_SYS_FIELDS.seq).toBe("__seq__")
		})
	})

	describe("Type inference", () => {
		it("infers types", () => {
			const o: TOrderBy = { a: "asc" }
			const r: TRow = { foo: "bar" } as TRow
			expect(o).toBeDefined()
			expect(r).toBeDefined()
		})
	})
})