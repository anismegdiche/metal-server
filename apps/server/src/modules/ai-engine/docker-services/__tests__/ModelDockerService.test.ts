//
//
//

import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import type { TAiDockerService } from "../../types/TAiDockerService"
import { AudioAutomaticSpeechRecognitionDockerService, AudioSpeakerDiarizationDockerService } from "../AudioDockerService"
import { BaseDockerServicesFor } from "../BaseDockerService"
import { DataColumnTypeDetectionDockerService } from "../DataDockerService"
import { DocumentParsingDockerService, DocumentTableExtractionDockerService } from "../DocumentDockerService"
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
import {
	TextEntityExtractionDockerService,
	TextFewShotClassificationDockerService,
	TextPiiDetectionDockerService,
	TextSimilarityDockerService,
} from "../TextDockerService"

//
const SERVICES_DIR = fileURLToPath(new URL("../../../../../../../.docker/ai-engines/services/", import.meta.url))

function readServiceFile(relativePath: string): string {
	return readFileSync(`${SERVICES_DIR}${relativePath}`, "utf8")
}

function fromImage(dockerfile: string): string | undefined {
	return /^FROM\s+(\S+)/m.exec(readServiceFile(dockerfile))?.[1]
}

function stages(dockerfile: string): string[] {
	return [...readServiceFile(dockerfile).matchAll(/^FROM\s+\S+\s+AS\s+(\w+)/gm)].map((m) => m[1] as string)
}

function defaultVariantFrom(dockerfile: string): string | undefined {
	return /^FROM\s+\S+:1\.0\.0-\$\{VARIANT\}/m.test(readServiceFile(dockerfile)) ? "slim" : undefined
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
	[SentenceTransformersDockerService, ["text/similarity-xx/Dockerfile", "text/few-shot-classification-xx/Dockerfile"]],
	[
		GlinerDockerService,
		["text/pii-detection-xx/Dockerfile", "text/entity-extraction-xx/Dockerfile", "data/column-type-detection/Dockerfile"],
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

const VARIANT_DEPENDENTS: TAiDockerService[] = [
	TextSimilarityDockerService,
	TextFewShotClassificationDockerService,
	TextPiiDetectionDockerService,
	TextEntityExtractionDockerService,
	DataColumnTypeDetectionDockerService,
	DocumentParsingDockerService,
	DocumentTableExtractionDockerService,
	AudioAutomaticSpeechRecognitionDockerService,
	AudioSpeakerDiarizationDockerService,
]

function composeBlock(name: string, compose: string): string {
	const start = compose.indexOf(`  ${name}:`)
	expect(start).toBeGreaterThanOrEqual(0)
	return compose.slice(start).split(/\n\s*\n/)[0] as string
}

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

	const variantModels = ModelDockerServices.filter((s) => s.SupportsModelVariants)

	it.each(variantModels.map((s) => [s.Name, s] as [string, TAiDockerService]))(
		"%s Dockerfile has base, converter, full and slim targets with slim last",
		(_name, service) => {
			expect(stages(service.Dockerfile as string)).toEqual(["base", "converter", "full", "slim"])
		},
	)

	it.each(
		DEPENDENTS.filter(([service]) => service.SupportsModelVariants).flatMap(([service, dockerfiles]) =>
			dockerfiles.map((d) => [d, service] as const),
		),
	)("%s builds FROM the variant-tagged model image", (dockerfile, service) => {
		expect(defaultVariantFrom(dockerfile)).toBe("slim")
		expect(fromImage(dockerfile)).toBe(`${service.ImageName}-\${VARIANT}`)
	})

	it.each(VARIANT_DEPENDENTS.map((s) => [s.Name, s] as [string, TAiDockerService]))(
		"%s is wired for slim/full variants",
		(name, service) => {
			expect(service.SupportsModelVariants).toBe(true)
			expect(service.DockerVolume?.length).toBeGreaterThan(0)
		},
	)

	it("wires every variant dependent into docker-compose", () => {
		const compose = readFileSync(`${SERVICES_DIR}../docker-compose.yml`, "utf8").replace(/\r\n/g, "\n")
		for (const service of VARIANT_DEPENDENTS) {
			const block = composeBlock(service.Name as string, compose)
			expect(block).toContain(`image: ${service.ImageName}-\${VARIANT:-slim}`)
			expect(block).toContain(`dockerfile: ${service.Dockerfile}`)
			expect(block).toContain("VARIANT: ${VARIANT:-slim}")
		}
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
		const image = service.SupportsModelVariants
			? `${service.ImageName}-\${VARIANT:-slim}`
			: service.ImageName
		expect(block).toContain(`image: ${image}`)
		expect(block).toContain("context: ./services")
		expect(block).toContain(`dockerfile: ${service.Dockerfile}`)
		if (service.SupportsModelVariants) expect(block).toContain("target: ${VARIANT:-slim}")
	})

	describe("ModelDockerServicesFor", () => {
		it("should return only the model images the tasks need, once, in build order", () => {
			expect(
				ModelDockerServicesFor([
					"audio-speaker-diarization",
					"text-similarity-xx",
					"text-translation-xx",
					"audio-automatic-speech-recognition",
				]),
			).toEqual([SentenceTransformersDockerService, WhisperDockerService])
		})

		it("should return nothing for tasks without a model image", () => {
			expect(ModelDockerServicesFor(["text-translation-xx", "ocr-image-to-string", "image-barcode-reading"])).toEqual([])
		})
	})

	describe("BaseDockerServicesFor", () => {
		it.each([
			[["text-translation-xx"], ["base-text"]],
			[["data-forecasting"], ["base-text"]],
			[["document-parsing", "image-anonymization"], ["base-image"]],
			[["ocr-handwriting-to-string"], ["base-image"]],
			[["ocr-image-to-string"], []],
			[
				["audio-speaker-diarization", "text-translation-xx", "image-barcode-reading"],
				["base-text", "base-image", "base-audio"],
			],
		])("%j → %j", (aiTasks, expected) => {
			expect(BaseDockerServicesFor(aiTasks).map((s) => s.Name)).toEqual(expected)
		})
	})
})
