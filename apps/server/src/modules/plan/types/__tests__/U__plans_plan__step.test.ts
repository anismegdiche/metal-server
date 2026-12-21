import { describe, expect, it } from "vitest"
import { AI_ENGINE } from "../../../ai-engine/@consts"
import { IMAGE_TASK } from "../../../ai-engine/consts/IMAGE"
import { LANG_ISO } from "../../../ai-engine/consts/LANG"
import { OCR_TASK } from "../../../ai-engine/consts/OCR"
import { TEXT_TASK } from "../../../ai-engine/consts/TEXT"
import { STEP } from "../../@consts"
import {
	type U__plans_plan__step,
	type U__plans_plan__step_Params,
	z_U__plans_plan__step,
	z_U__plans_plan__step_Params,
} from "../U__plans_plan__step"

describe("U__plans_plan__step schema validation", () => {
	describe("z_U__plans_plan__step_Params", () => {
		it("should accept debug params", () => {
			const result = z_U__plans_plan__step_Params.parse("hello")
			expect(result).toBe("hello")
		})

		it("should accept select params", () => {
			const result = z_U__plans_plan__step_Params.parse({ schema: "s", entity: "e" })
			expect(result).toHaveProperty("schema", "s")
		})

		it("should accept break params (null)", () => {
			const result = z_U__plans_plan__step_Params.parse(null)
			expect(result).toBeNull()
		})

		it("should reject unknown step params", () => {
			expect(() => z_U__plans_plan__step_Params.parse(12345)).toThrow()
		})
	})

	describe("z_U__plans_plan__step", () => {
		it("should accept debug step", () => {
			const result = z_U__plans_plan__step.parse({ [STEP.DEBUG]: "msg" })
			expect(result).toEqual({ [STEP.DEBUG]: "msg" })
		})

		it("should accept break step", () => {
			const result = z_U__plans_plan__step.parse({ [STEP.BREAK]: null })
			expect(result).toEqual({ [STEP.BREAK]: null })
		})

		it("should accept select step", () => {
			const result = z_U__plans_plan__step.parse({ [STEP.SELECT]: { schema: "s", entity: "e" } })
			expect(result).toHaveProperty(STEP.SELECT)
		})

		it("should accept pick step", () => {
			const result = z_U__plans_plan__step.parse({ [STEP.PICK]: { fields: ["a"] } })
			expect(result).toHaveProperty(STEP.PICK)
		})

		it("should accept map step", () => {
			const result = z_U__plans_plan__step.parse({ [STEP.MAP]: { script: "return $row;" } })
			expect(result).toHaveProperty(STEP.MAP)
		})

		it("should accept run step with image-to-text and no params", () => {
			const result = z_U__plans_plan__step.parse({
				[STEP.RUN]: {
					ai: AI_ENGINE.IMAGE,
					task: IMAGE_TASK.IMAGE_TO_TEXT,
					input: "content",
					output: { description: "${{ $result.text }}" },
				},
			})
			expect(result).toHaveProperty(STEP.RUN)
		})

		it("should accept run step with ocr params", () => {
			const result = z_U__plans_plan__step.parse({
				[STEP.RUN]: {
					ai: AI_ENGINE.OCR,
					task: OCR_TASK.IMAGE_TO_STRING,
					input: "content",
				},
			})
			expect(result).toHaveProperty(STEP.RUN)
		})

		it("should accept run step with text translation-xx", () => {
			const result = z_U__plans_plan__step.parse({
				[STEP.RUN]: {
					ai: AI_ENGINE.TEXT,
					task: TEXT_TASK.TRANSLATION,
					input: "content",
					params: { source: LANG_ISO.en_EN, target: LANG_ISO.fr_FR },
				},
			})
			expect(result).toHaveProperty(STEP.RUN)
		})

		it("should reject run step with unknown task", () => {
			expect(() =>
				z_U__plans_plan__step.parse({
					[STEP.RUN]: { ai: AI_ENGINE.IMAGE, task: "nope", input: "content" },
				}),
			).toThrow()
		})

		it("should reject run step without input", () => {
			expect(() =>
				z_U__plans_plan__step.parse({ [STEP.RUN]: { ai: AI_ENGINE.IMAGE, task: IMAGE_TASK.IMAGE_TO_TEXT } }),
			).toThrow()
		})

		it("should reject unknown step command", () => {
			expect(() => z_U__plans_plan__step.parse({ unknown_cmd: {} })).toThrow()
		})

		it("should reject empty object", () => {
			expect(() => z_U__plans_plan__step.parse({})).toThrow()
		})
	})

	describe("Type inference", () => {
		it("should infer types", () => {
			const p: U__plans_plan__step_Params = "msg" as U__plans_plan__step_Params
			const s: U__plans_plan__step = { [STEP.DEBUG]: "msg" } as U__plans_plan__step
			expect(p).toBeDefined()
			expect(s).toBeDefined()
		})
	})
})
