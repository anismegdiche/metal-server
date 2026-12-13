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

	describe("BuildServiceImage", () => {
		const service = {
			Name: "test",
			ImageName: "test-image:1.0.0",
			ImageContext: {},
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
		})

		it("rejects when the build stream reports an error", async () => {
			mockDockerInstance.buildImage.mockResolvedValue(
				Readable.from([`${JSON.stringify({ error: "failed to solve", errorDetail: { message: "failed to solve" } })}\n`]),
			)

			await expect(AiDocker.BuildServiceImage(service)).rejects.toThrow("failed to solve")
		})
	})
})
