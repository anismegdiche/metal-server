import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { AiEngine } from "../../AiEngine"
import type { TAiDockerService } from "../../types/TAiDockerService"
import { AudioDockerServices } from "../AudioDockerService"
import { DataDockerServices } from "../DataDockerService"
import { DocumentDockerServices } from "../DocumentDockerService"
import { ImageDockerServices } from "../ImageDockerService"
import { ModelDockerServices } from "../ModelDockerService"
import { OcrDockerServices } from "../OcrDockerService"
import { TextDockerServices } from "../TextDockerService"

const SERVICES_DIR = fileURLToPath(new URL("../../../../../../../.docker/ai-engines/services/", import.meta.url))
const COMPOSE = readFileSync(`${SERVICES_DIR}../docker-compose.yml`, "utf8").replace(/\r\n/g, "\n")
const SLIM_OVERRIDE = readFileSync(`${SERVICES_DIR}../compose.slim.yaml`, "utf8").replace(/\r\n/g, "\n")

const ALL_SERVICES: TAiDockerService[] = [
	...ModelDockerServices,
	...TextDockerServices,
	...OcrDockerServices,
	...ImageDockerServices,
	...AudioDockerServices,
	...DocumentDockerServices,
	...DataDockerServices,
]

function readDockerfile(service: TAiDockerService): string {
	return readFileSync(`${SERVICES_DIR}${service.Dockerfile}`, "utf8").replace(/\r\n/g, "\n")
}

function composeBlock(name: string): string {
	const start = COMPOSE.indexOf(`  ${name}:`)
	expect(start).toBeGreaterThanOrEqual(0)
	return COMPOSE.slice(start).split(/\n\s*\n/)[0] as string
}

describe("AI engine image variants", () => {
	it("covers every AI-engine service (40 services)", () => {
		expect(ALL_SERVICES).toHaveLength(40)
		expect(new Set(ALL_SERVICES.map((s) => s.Name)).size).toBe(40)
	})

	it("base compose has no /data/models mount (full images bake models in)", () => {
		expect(COMPOSE).not.toContain("/data/models")
	})

	it.each(ALL_SERVICES.map((s) => [s.Name as string, s] as const))(
		"%s: slim/full targets, startup bootstrap, variants in compose and mount",
		(name, service) => {
			const dockerfile = readDockerfile(service)
			const stages = [...dockerfile.matchAll(/^FROM\s+\S+\s+AS\s+(\w+)/gm)].map((m) => m[1])
			expect(stages.slice(-4)).toEqual(["base", "converter", "full", "slim"])

			const slimIdx = dockerfile.lastIndexOf("FROM base AS slim")
			const fullIdx = dockerfile.lastIndexOf("FROM base AS full")
			const converterIdx = dockerfile.lastIndexOf("FROM base AS converter")
			expect(converterIdx).toBeGreaterThan(0)
			expect(fullIdx).toBeGreaterThan(converterIdx)
			expect(slimIdx).toBeGreaterThan(fullIdx)

			// Slim downloads models at startup via ENTRYPOINT (or inherits it from a variant model image).
			const slim = dockerfile.slice(slimIdx)
			const inheritsVariantModel = /^FROM\s+metal-ai-engine-model-\S+-\$\{VARIANT\}/m.test(dockerfile)
			expect(slim.includes('ENTRYPOINT ["/app/model_bootstrap.sh"]') || inheritsVariantModel).toBe(true)
			expect(slim.includes("ENV HF_HUB_OFFLINE=1")).toBe(false)

			// Full is offline and never runs the slim download entrypoint.
			const full = dockerfile.slice(fullIdx, slimIdx)
			expect(full.includes('ENTRYPOINT ["/app/model_bootstrap.sh"]')).toBe(false)
			expect(
				full.includes("ENV HF_HUB_OFFLINE=1") ||
					full.includes("COPY --from=converter") ||
					full.includes("COPY --from=metal-ai-engine-model-"),
			).toBe(true)

			// Shared bootstrap files must be present in the build context.
			const src = service.ImageContext?.src ?? []
			expect(src).toContain("model_bootstrap.sh")
			expect(src).toContain("download_hf_model.py")
			for (const match of dockerfile.matchAll(/^COPY\s+(?!--from)(\S+)\s+\S+/gm)) {
				const source = match[1] as string
				expect(src.some((entry: string) => source === entry || source.startsWith(`${entry}/`))).toBe(true)
				expect(existsSync(`${SERVICES_DIR}${source}`)).toBe(true)
			}

			// Dockerode service definition: variant-aware tag + slim mount at /data/models.
			expect(service.SupportsModelVariants).toBe(true)
			expect(service.DockerVolume).toEqual([`${AiEngine.modelsPath}:/data/models`])

			// Base compose: variant tag, target, build arg, and no model volume.
			const block = composeBlock(name)
			expect(block).toContain(`image: ${service.ImageName}-\${VARIANT:-slim}`)
			expect(block).toContain(`dockerfile: ${service.Dockerfile}`)
			expect(block).toContain("target: ${VARIANT:-slim}")
			expect(block).toContain("VARIANT: ${VARIANT:-slim}")
			expect(block).not.toContain("/data/models")

			// Slim override: single model mount for every service.
			expect(SLIM_OVERRIDE).toContain(`  ${name}:\n    volumes:\n      - \${AI_MODELS_PATH:-./models}:/data/models`)
		},
	)
})
