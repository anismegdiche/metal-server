import { beforeEach, describe, expect, it, vi } from "vitest"
import { AiEngine } from "../../ai-engine/AiEngine"
import { AuthProvider } from "../../auth/AuthProvider"
import { Cache } from "../../cache/Cache"
import { PlansManager } from "../../plan/PlansManager"
import { Schedule } from "../../plan/Schedule"
import { Source } from "../../source/Source"
import { ConfigManager } from "../ConfigManager"
import { ServerCore } from "../ServerCore"
import { ServerEndpoint } from "../ServerEndpoint"
import { ServerInitializer } from "../ServerInitializer"

vi.mock("@metal/config", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@metal/config")>()
	return {
		...actual,
		_MTR_: {
			SERVER_VERSION: "server:version",
			SERVER_UPTIME: "server:uptime",
			SERVER_MEMORY_USAGE: "server:memory:usage",
			SERVER_CPU_USAGE: "server:cpu:usage",
			HTTP_REQUESTS_TOTAL: "http:requests:total",
			HTTP_REQUESTS_ACTIVE: "http:requests:active",
			HTTP_REQUESTS_2XX: "http:requests:2xx",
			HTTP_REQUESTS_3XX: "http:requests:3xx",
			HTTP_REQUESTS_4XX: "http:requests:4xx",
			HTTP_REQUESTS_5XX: "http:requests:5xx",
			HTTP_REQUESTS_AVG_DURATION: "http:requests:avg_duration",
			SOURCES_TOTAL: "sources:total",
			SOURCES_ACTIVE: "sources:active",
			SOURCES_DETAILS: "sources:details",
			SCHEDULES_TOTAL: "schedules:total",
			SCHEDULES_ACTIVE: "schedules:active",
			SCHEDULES_DETAILS: "schedules:details",
		},
	}
})
vi.mock("../ConfigManager")
vi.mock("../ConfigStore")
vi.mock("../../metrics/MetricsCollector", () => ({
	MetricsCollector: {
		Clear: vi.fn(),
		DispatchEvent_set: vi.fn(),
	},
}))
vi.mock("../../schema/Schema", () => ({
	Schema: {
		Init: vi.fn(),
	},
}))
vi.mock("../../source/Source")
vi.mock("../../source/DataProvider")
vi.mock("../../cache/Cache", () => ({
	Cache: {
		Init: vi.fn(),
		Connect: vi.fn(),
		Get: vi.fn(),
		IsEnabled: true,
	},
}))
vi.mock("../../ai-engine/AiEngine")
vi.mock("../../plan/PlansManager", () => ({
	PlansManager: {
		Init: vi.fn(),
	},
}))
vi.mock("../../plan/Schedule")
vi.mock("../../auth/AuthProvider", () => ({
	AuthProvider: {
		SetCurrent: vi.fn(),
		Provider: {
			Init: vi.fn(),
		},
	},
}))
vi.mock("../../auth/Roles")
vi.mock("../ServerEndpoint")
vi.mock("../../../utils/Convert", () => ({
	Convert: {
		HumainSizeToBytes: vi.fn().mockReturnValue(1024),
	},
}))

describe("ServerCore", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	describe("Init", () => {
		it("should initialize all components in order", async () => {
			vi.mocked(ConfigManager.Get).mockImplementation((key: string) => {
				if (key === "server.verbosity") return "debug"
				if (key === "server.authentication") return { provider: "local" }
				if (key === "server.response-limit") return "10mb"
				return undefined
			})
			vi.spyOn(ServerCore, "LoadModuleHooks").mockResolvedValue()
			vi.spyOn(ServerInitializer, "StartWatcher").mockImplementation(() => {})

			await ServerCore.Init()

			expect(ConfigManager.Init).toHaveBeenCalled()
			expect(Source.Init).toHaveBeenCalled()
			expect(Cache.Init).toHaveBeenCalled()
			expect(Cache.Connect).toHaveBeenCalled()
			expect(AiEngine.Init).toHaveBeenCalled()
			expect(PlansManager.Init).toHaveBeenCalled()
			expect(Schedule.Init).toHaveBeenCalledWith(true)
			expect(AuthProvider.SetCurrent).toHaveBeenCalledWith("local")
			expect(ServerEndpoint.RegisterMiddleware).toHaveBeenCalled()
			expect(ServerCore.LoadModuleHooks).toHaveBeenCalled()
			expect(ServerEndpoint.InitApi).toHaveBeenCalled()
			expect(ServerInitializer.StartWatcher).toHaveBeenCalled()
		})
	})
})
