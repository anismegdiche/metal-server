import { describe, expect, it } from "vitest"
import { type T__ai_engines, z_T__ai_engines } from "../T__ai_engines"
import {
	type T__ai_engines_ai_engine,
	z_AI_ENGINE_TASK_MATRIX,
	z_T__ai_engines_ai_engine,
} from "../T__ai_engines_ai_engine"

describe("T__ai_engines schema validation", () => {
	describe("z_AI_ENGINE_TASK_MATRIX", () => {
		it.each([
			"ocr-image-to-string",
			"ocr-handwriting-to-string",
			"text-translation",
			"text-pii-detection",
			"text-embedding",
			"image-zero-shot-classification",
			"audio-speaker-diarization",
			"document-parsing",
			"document-table-extraction",
			"data-anomaly-detection",
			"data-forecasting",
			"data-column-type-detection",
		])("should accept %s", (engine) => {
			expect(z_AI_ENGINE_TASK_MATRIX.safeParse(engine).success).toBe(true)
		})

		it.each(["ocr-[object Object]", "text-unknown", "document-translation", "data"])("should reject %s", (engine) => {
			expect(z_AI_ENGINE_TASK_MATRIX.safeParse(engine).success).toBe(false)
		})
	})

	describe("z_T__ai_engines_ai_engine", () => {
		it("should accept minimal with engine", () => {
			const result = z_T__ai_engines_ai_engine.parse({ engine: "ocr-image-to-string" })
			expect(result.engine).toBe("ocr-image-to-string")
		})

		it("should accept optional model and url", () => {
			const result = z_T__ai_engines_ai_engine.parse({
				engine: "ocr-image-to-string",
				model: "m",
				url: "http://localhost:5000",
			})
			expect(result.model).toBe("m")
			expect(result.url).toBe("http://localhost:5000")
		})

		it("should reject missing engine", () => {
			expect(() => z_T__ai_engines_ai_engine.parse({})).toThrow()
		})

		it("should reject invalid url", () => {
			expect(() => z_T__ai_engines_ai_engine.parse({ engine: "ocr-image-to-string", url: "not-url" })).toThrow()
		})
	})

	describe("z_T__ai_engines", () => {
		it("should accept a record", () => {
			const result = z_T__ai_engines.parse({ ocr: { engine: "ocr-image-to-string" } })
			expect(result.ocr).toBeDefined()
		})

		it("should accept empty object", () => {
			expect(z_T__ai_engines.parse({})).toEqual({})
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const e: T__ai_engines_ai_engine = { engine: "ocr-image-to-string" }
			const all: T__ai_engines = {}
			expect(e).toBeDefined()
			expect(all).toBeDefined()
		})
	})
})
