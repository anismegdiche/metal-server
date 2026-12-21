import { beforeEach, describe, expect, it, vi } from "vitest"
import { AiBuilder } from "../AiBuilder"
import { AiDocker } from "../AiDocker"

vi.mock("../AiDocker")

function engineMock(serviceName: string) {
	return class {
		Prepare() {
			return Promise.resolve()
		}
		AiDockerService = { [serviceName]: { Name: serviceName, ImageName: `metal-ai-engine-${serviceName}:1.0.0` } }
	}
}

vi.mock("../engine/Ocr", () => ({ Ocr: engineMock("ocr") }))
vi.mock("../engine/Text", () => ({ Text: engineMock("text-translation-xx") }))
vi.mock("../engine/Image", () => ({ Image: engineMock("image-object-detection") }))
vi.mock("../engine/Audio", () => ({ Audio: engineMock("audio-speaker-diarization") }))
vi.mock("../engine/Document", () => ({ Document: engineMock("document-parsing") }))
vi.mock("../engine/Data", () => ({ Data: engineMock("data-forecasting") }))

describe("AiBuilder", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(AiDocker.BuildServiceImage).mockResolvedValue(undefined as any)
	})

	it("should prepare images for all engine types", async () => {
		await AiBuilder.PrepareImages()

		const built = vi.mocked(AiDocker.BuildServiceImage).mock.calls.map(([service]) => service.Name)
		for (const name of [
			"ocr",
			"text-translation-xx",
			"image-object-detection",
			"audio-speaker-diarization",
			"document-parsing",
			"data-forecasting",
		]) {
			expect(built).toContain(name)
		}
	})

	it.each([
		[
			"base-text",
			["model-gliclass", "model-sentence-transformers", "model-gliner"],
			["text-translation-xx", "data-forecasting"],
		],
		["base-image", ["model-docling"], ["image-object-detection", "document-parsing", "ocr"]],
		["base-audio", ["model-whisper"], ["audio-speaker-diarization"]],
	])("should build %s, then its model images, then its services", async (base, models, services) => {
		await AiBuilder.PrepareImages()

		const built = vi.mocked(AiDocker.BuildServiceImage).mock.calls.map(([service]) => service.Name)
		const baseIndex = built.indexOf(base)
		expect(baseIndex).toBeGreaterThanOrEqual(0)
		const modelIndexes = models.map((model) => built.indexOf(model))
		for (const index of modelIndexes) expect(index).toBeGreaterThan(baseIndex)
		for (const service of services) expect(built.indexOf(service)).toBeGreaterThan(Math.max(...modelIndexes))
	})

	it("should prepare specific ai engine", async () => {
		const mockAi = {
			Prepare: vi.fn().mockResolvedValue(undefined),
			AiDockerService: {
				s1: { Name: "service1" },
			},
		}

		await AiBuilder.PrepareAiEngines(mockAi as any)

		expect(mockAi.Prepare).toHaveBeenCalled()
		expect(AiDocker.BuildServiceImage).toHaveBeenCalledWith({ Name: "service1" })
	})
})
