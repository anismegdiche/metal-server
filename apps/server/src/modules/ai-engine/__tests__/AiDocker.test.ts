import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Readable } from "node:stream"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mockDockerInstance = vi.hoisted(() => ({
	ping: vi.fn().mockResolvedValue(true),
	listContainers: vi.fn().mockResolvedValue([]),
	listImages: vi.fn().mockResolvedValue([]),
	createContainer: vi.fn(),
	getContainer: vi.fn(),
	createNetwork: vi.fn().mockResolvedValue({}),
	listNetworks: vi.fn().mockResolvedValue([]),
	pull: vi.fn(),
	buildImage: vi.fn(),
	modem: {
		followProgress: vi.fn(),
	},
}))

vi.mock("dockerode", () => ({
	default: class MockDocker {
		constructor() {
			Object.assign(this, mockDockerInstance)
		}
	},
}))

vi.mock("../../core/ConfigManager")

// Import after mocking
import { ConfigManager } from "../../core/ConfigManager"
import { AiDocker } from "../AiDocker"

describe("AiDocker", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		AiDocker.docker = mockDockerInstance as any
		AiDocker.ImageVariant = "slim"
	})

	describe("Init", () => {
		it("should initialize and call CleanStack and CreateNetwork if not in build mode", async () => {
			vi.spyOn(ConfigManager, "Get").mockReturnValue({
				"scale-interval": 1000,
				auto_scale: true,
				params: {},
			})

			const cleanStackSpy = vi.spyOn(AiDocker, "CleanStack").mockResolvedValue(undefined)
			const createNetworkSpy = vi.spyOn(AiDocker, "CreateNetwork").mockResolvedValue(undefined as any)
			const startCaddySpy = vi.spyOn(AiDocker, "StartCaddy").mockResolvedValue(undefined)
			const startScalerSpy = vi.spyOn(AiDocker, "StartScaler").mockImplementation(() => {})

			await AiDocker.Init(false)

			expect(mockDockerInstance.ping).toHaveBeenCalled()
			expect(cleanStackSpy).toHaveBeenCalled()
			expect(createNetworkSpy).toHaveBeenCalled()
			expect(startCaddySpy).toHaveBeenCalled()
			expect(startScalerSpy).toHaveBeenCalled()
		})
	})

	describe("_convertStreamToLog", () => {
		it("treats colored apt warnings as normal log lines", () => {
			const line = JSON.stringify({
				stream: "\u001b[91mdebconf: delaying package configuration, since apt-utils is not installed\n\u001b[0m",
			})

			const entries = AiDocker._convertStreamToLog(line)

			expect(entries).toHaveLength(1)
			expect(entries[0]?.isError).toBe(false)
			expect(entries[0]?.message).toContain("debconf")
			expect(entries[0]?.message).not.toContain("\u001b")
		})

		it("flags docker error objects", () => {
			const line = JSON.stringify({ errorDetail: { message: "build failed" }, error: "build failed" })

			expect(AiDocker._convertStreamToLog(line)).toEqual([{ message: "build failed", isError: true }])
		})

		it("parses multiple newline-delimited messages", () => {
			const payload = [JSON.stringify({ stream: "one" }), JSON.stringify({ stream: "two" })].join("\n")

			expect(AiDocker._convertStreamToLog(payload)).toEqual([
				{ message: "one", isError: false },
				{ message: "two", isError: false },
			])
		})
	})

	describe("ListActiveContainers", () => {
		it("filters variant containers by variant and leaves plain services unchanged", async () => {
			const variantService = { Name: "variant", ImageName: "variant:1.0.0", SupportsModelVariants: true } as any
			const plainService = { Name: "plain", ImageName: "plain:1.0.0" } as any

			await AiDocker.ListActiveContainers(variantService)
			expect(mockDockerInstance.listContainers).toHaveBeenLastCalledWith({
				filters: { label: ["service=variant", "variant=slim"] },
			})

			await AiDocker.ListActiveContainers(plainService)
			expect(mockDockerInstance.listContainers).toHaveBeenLastCalledWith({
				filters: { label: ["service=plain"] },
			})
		})
	})

	describe("CreateServiceContainer", () => {
		const config = {
			cpu: 1,
			memory: 1,
			"cpu-scale-up": 2,
			"cpu-scale-down": 0.5,
			"scale-interval": 1000,
			"scale-down-grace-period": 1000,
			cors: {},
		} as any

		beforeEach(() => {
			AiDocker.ImageVariant = "slim"
			AiDocker.Config = config
			AiDocker.Instances = new Map()
			mockDockerInstance.createContainer.mockResolvedValue({
				start: vi.fn().mockResolvedValue(undefined),
			})
		})

		it("allows an empty slim model bind mount and creates its host directory", async () => {
			const hostDir = path.join(os.tmpdir(), `metal-slim-models-${Date.now()}-${Math.random().toString(36).slice(2)}`)
			const service = {
				Name: "slim-service",
				ImageName: "test-image:1.0.0",
				SupportsModelVariants: true,
				PipeLoaded: true,
				DockerVolume: [`${hostDir}:/data/models`],
			} as any

			await (AiDocker as any).CreateServiceContainer(service)

			expect(fs.existsSync(hostDir)).toBe(true)
			expect(fs.readdirSync(hostDir)).toEqual([])
			expect(mockDockerInstance.createContainer).toHaveBeenCalledWith(
				expect.objectContaining({
					Image: "test-image:1.0.0-slim",
					HostConfig: expect.objectContaining({ Binds: [`${hostDir}:/data/models`] }),
				}),
			)
			expect(mockDockerInstance.createContainer.mock.calls[0]?.[0]?.name).toContain("_slim_")
			fs.rmSync(hostDir, { recursive: true, force: true })
		})

		it("does not mount models for full images", async () => {
			AiDocker.ImageVariant = "full"
			const service = {
				Name: "full-service",
				ImageName: "test-image:1.0.0",
				SupportsModelVariants: true,
				PipeLoaded: true,
				DockerVolume: ["/definitely-missing-metal-models:/models"],
			} as any

			await (AiDocker as any).CreateServiceContainer(service)

			expect(mockDockerInstance.createContainer).toHaveBeenCalledWith(
				expect.objectContaining({
					Image: "test-image:1.0.0-full",
					HostConfig: expect.objectContaining({ Binds: undefined }),
				}),
			)
			expect(mockDockerInstance.createContainer.mock.calls[0]?.[0]?.name).toContain("_full_")
		})
	})

	describe("BuildServiceImage", () => {
		const service = {
			Name: "test",
			ImageName: "test-image:1.0.0",
			ImageContext: {},
			SupportsModelVariants: true,
		} as any

		it("resolves when the build stream only contains warnings", async () => {
			mockDockerInstance.buildImage.mockResolvedValue(
				Readable.from([
					`${JSON.stringify({ stream: "Step 1/1\n" })}\n`,
					`${JSON.stringify({ stream: "\u001b[91mdebconf: a warning\n\u001b[0m" })}\n`,
					`${JSON.stringify({ stream: "Successfully built abc\n" })}\n`,
				]),
			)

			await expect(AiDocker.BuildServiceImage(service)).resolves.toBeUndefined()
			expect(mockDockerInstance.buildImage).toHaveBeenCalledWith(
				service.ImageContext,
				expect.objectContaining({ t: "test-image:1.0.0-slim", target: "slim" }),
			)
		})

		it("rejects when the build stream reports an error", async () => {
			mockDockerInstance.buildImage.mockResolvedValue(
				Readable.from([`${JSON.stringify({ error: "failed to solve", errorDetail: { message: "failed to solve" } })}\n`]),
			)

			await expect(AiDocker.BuildServiceImage(service)).rejects.toThrow("failed to solve")
		})
	})
})
