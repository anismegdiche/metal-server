//
//
//

import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import type { TAiDockerService } from "../../types/TAiDockerService"
import { BaseDockerServicesFor } from "../BaseDockerService"
import {
	DoclingDockerService,
	GliClassDockerService,
	GlinerDockerService,
	MODEL_IMAGE_BY_AI_TASK,
	ModelDockerServices,
	ModelDockerServicesFor,
	SentenceTransformersDockerService,
	WhisperDockerService,
} from "../ModelDockerService"

//
const SERVICES_DIR = fileURLToPath(new URL("../../../../../../../.docker/ai-engines/services/", import.meta.url))

function readServiceFile(relativePath: string): string {
	return readFileSync(`${SERVICES_DIR}${relativePath}`, "utf8")
}

function fromImage(dockerfile: string): string | undefined {
	return /^FROM\s+(\S+)/m.exec(readServiceFile(dockerfile))?.[1]
}

function copySources(dockerfile: string): string[] {
	return [...readServiceFile(dockerfile).matchAll(/^COPY\s+(?!--from)(\S+)\s+\S+/gm)].map((m) => m[1] as string)
}

/** Service Dockerfiles that build FROM each model image */
const DEPENDENTS: [TAiDockerService, string[]][] = [
	[
		GliClassDockerService,
		["text/zero-shot-classification-xx/Dockerfile", "text/zero-shot-classification-en/Dockerfile"],
	],
	[
		SentenceTransformersDockerService,
		["text/similarity/Dockerfile", "text/embedding/Dockerfile", "text/few-shot-classification/Dockerfile"],
	],
	[
		GlinerDockerService,
		["text/pii-detection/Dockerfile", "text/entity-extraction/Dockerfile", "data/column-type-detection/Dockerfile"],
	],
	[DoclingDockerService, ["document/parsing/Dockerfile", "document/table-extraction/Dockerfile"]],
	[WhisperDockerService, ["audio/automatic-speech-recognition/Dockerfile", "audio/speaker-diarization/Dockerfile"]],
]

/** Base image each model image builds FROM */
const MODEL_BASE: [TAiDockerService, string][] = [
	[GliClassDockerService, "metal-ai-engine-base-text:1.0.0"],
	[SentenceTransformersDockerService, "metal-ai-engine-base-text:1.0.0"],
	[GlinerDockerService, "metal-ai-engine-base-text:1.0.0"],
	[DoclingDockerService, "metal-ai-engine-base-image:1.0.0"],
	[WhisperDockerService, "metal-ai-engine-base-audio:1.0.0"],
]

const byName = ModelDockerServices.map((s) => [s.Name, s] as [string, TAiDockerService])

describe("ModelDockerService", () => {
	it("should list every model image", () => {
		expect(ModelDockerServices).toEqual([
			GliClassDockerService,
			SentenceTransformersDockerService,
			GlinerDockerService,
			DoclingDockerService,
			WhisperDockerService,
		])
	})

	it.each(byName)("%s: image name follows the metal-ai-engine-<name> convention", (name, service) => {
		expect(service.ImageName).toBe(`metal-ai-engine-${name}:1.0.0`)
	})

	it.each(byName)("%s: Dockerfile exists and only COPYs files inside the build context", (_name, service) => {
		const dockerfile = service.Dockerfile as string
		expect(existsSync(`${SERVICES_DIR}${dockerfile}`)).toBe(true)

		const src = service.ImageContext?.src ?? []
		for (const source of copySources(dockerfile)) {
			expect(src.some((entry) => source === entry || source.startsWith(`${entry}/`))).toBe(true)
			expect(existsSync(`${SERVICES_DIR}${source}`)).toBe(true)
		}
	})

	it.each(
		MODEL_BASE.map(([service, base]) => [service.Name, service, base] as const),
	)("%s builds FROM its base image", (_name, service, base) => {
		expect(fromImage(service.Dockerfile as string)).toBe(base)
	})

	it.each(
		DEPENDENTS.flatMap(([service, dockerfiles]) => dockerfiles.map((d) => [d, service] as const)),
	)("%s builds FROM the model image name the server builds", (dockerfile, service) => {
		expect(fromImage(dockerfile)).toBe(service.ImageName)
	})

	it("should map every dependent service to its model image", () => {
		const mapped = Object.entries(MODEL_IMAGE_BY_AI_TASK).map(([aiTask, service]) => [aiTask, service.Name])
		const expected = DEPENDENTS.flatMap(([service, dockerfiles]) =>
			dockerfiles.map((d) => {
				const [engine, folder] = d.split("/") as [string, string]
				// <engine>/<task>/Dockerfile → <engine>-<task>
				return [`${engine}-${folder}`, service.Name]
			}),
		)
		expect(mapped.sort()).toEqual(expected.sort())
	})

	it.each(byName)("%s: docker-compose builds the same image from the shared services context", (name, service) => {
		const compose = readFileSync(`${SERVICES_DIR}../docker-compose.yml`, "utf8").replace(/\r\n/g, "\n")
		const block = compose.slice(compose.indexOf(`  ${name}:`)).split(/\n\s*\n/)[0] as string
		expect(block).toContain(`image: ${service.ImageName}`)
		expect(block).toContain("context: ./services")
		expect(block).toContain(`dockerfile: ${service.Dockerfile}`)
	})

	describe("ModelDockerServicesFor", () => {
		it("should return only the model images the tasks need, once, in build order", () => {
			expect(
				ModelDockerServicesFor([
					"audio-speaker-diarization",
					"text-embedding",
					"text-similarity",
					"text-translation",
					"audio-automatic-speech-recognition",
				]),
			).toEqual([SentenceTransformersDockerService, WhisperDockerService])
		})

		it("should return nothing for tasks without a model image", () => {
			expect(ModelDockerServicesFor(["text-translation", "ocr-image-to-string", "image-barcode-reading"])).toEqual([])
		})
	})

	describe("BaseDockerServicesFor", () => {
		it.each([
			[["text-translation"], ["base-text"]],
			[["data-forecasting"], ["base-text"]],
			[["document-parsing", "image-anonymization"], ["base-image"]],
			[["ocr-handwriting-to-string"], ["base-image"]],
			[["ocr-image-to-string"], []],
			[
				["audio-speaker-diarization", "text-ner", "image-barcode-reading"],
				["base-text", "base-image", "base-audio"],
			],
		])("%j → %j", (aiTasks, expected) => {
			expect(BaseDockerServicesFor(aiTasks).map((s) => s.Name)).toEqual(expected)
		})
	})
})
