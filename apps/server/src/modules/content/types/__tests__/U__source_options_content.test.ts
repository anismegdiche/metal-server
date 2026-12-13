import { describe, expect, it } from "vitest"
import { CONTENT } from "../../@consts"
import { type U__source_options_content, z_U__source_options_content } from "../U__source_options_content"
import { z_U__source_options_content_csv } from "../U__source_options_content_csv"
import { z_U__source_options_content_json } from "../U__source_options_content_json"
import { z_U__source_options_content_parquet } from "../U__source_options_content_parquet"
import { z_U__source_options_content_xlsx } from "../U__source_options_content_xlsx"
import { z_U__source_options_content_xml } from "../U__source_options_content_xml"

describe("U__source_options_content schema validation", () => {
	describe("individual variants", () => {
		it("csv", () => {
			const r = z_U__source_options_content_csv.parse({ "content-type": CONTENT.CSV, "csv-delimiter": ";" })
			expect(r["content-type"]).toBe(CONTENT.CSV)
		})
		it("json", () => {
			const r = z_U__source_options_content_json.parse({ "content-type": CONTENT.JSON, "json-path": "rows" })
			expect(r["content-type"]).toBe(CONTENT.JSON)
		})
		it("parquet", () => {
			const r = z_U__source_options_content_parquet.parse({ "content-type": CONTENT.PARQUET })
			expect(r["content-type"]).toBe(CONTENT.PARQUET)
		})
		it("xlsx", () => {
			const r = z_U__source_options_content_xlsx.parse({ "content-type": CONTENT.XLSX, "xlsx-sheet": "Sheet1" })
			expect(r["content-type"]).toBe(CONTENT.XLSX)
		})
		it("xml", () => {
			const r = z_U__source_options_content_xml.parse({ "content-type": CONTENT.XML })
			expect(r["content-type"]).toBe(CONTENT.XML)
		})
		it("rejects missing content-type", () => {
			expect(() => z_U__source_options_content_csv.parse({})).toThrow()
		})
	})

	describe("discriminated union", () => {
		it("accepts each content-type", () => {
			for (const ct of [CONTENT.CSV, CONTENT.JSON, CONTENT.PARQUET, CONTENT.XLSX, CONTENT.XML]) {
				const r = z_U__source_options_content.parse({ "content-type": ct })
				expect(r["content-type"]).toBe(ct)
			}
		})
		it("rejects unknown content-type", () => {
			expect(() => z_U__source_options_content.parse({ "content-type": "foo" })).toThrow()
		})
	})

	describe("Type inference", () => {
		it("infers type", () => {
			const v: U__source_options_content = { "content-type": CONTENT.JSON } as U__source_options_content
			expect(v).toBeDefined()
		})
	})
})