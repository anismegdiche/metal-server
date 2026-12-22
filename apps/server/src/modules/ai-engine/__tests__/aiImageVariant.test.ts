import { describe, expect, it } from "vitest"
import {
	AiImageNameForVariant,
	AiModelVolumeForVariant,
	BindMountHostPath,
	IsBindMount,
	ResolveAiImageVariant,
} from "../aiImageVariant"

describe("aiImageVariant", () => {
	it("defaults to slim", () => {
		expect(ResolveAiImageVariant(undefined)).toBe("slim")
	})

	it("accepts full", () => {
		expect(ResolveAiImageVariant("FULL")).toBe("full")
	})

	it("rejects unknown values", () => {
		expect(() => ResolveAiImageVariant("banana")).toThrow("Invalid VARIANT 'banana'")
	})

	it("adds variant to tagged image names", () => {
		expect(AiImageNameForVariant("metal/koboldcpp:1.0.0", "slim")).toBe("metal/koboldcpp:1.0.0-slim")
	})

	it("omits model volumes for full and keeps them for slim", () => {
		const binds = ["/host/models:/models"]
		expect(AiModelVolumeForVariant(binds, "full")).toBeUndefined()
		expect(AiModelVolumeForVariant(binds, "slim")).toEqual(binds)
	})

	it("distinguishes bind mounts from named volumes", () => {
		expect(IsBindMount("/host/models:/models")).toBe(true)
		expect(IsBindMount("./models:/models")).toBe(true)
		expect(IsBindMount("metal-model-cache:/models")).toBe(false)
	})

	it("parses Windows drive-letter bind paths", () => {
		expect(BindMountHostPath("C:\\docker_volumes\\models:/models")).toBe("C:\\docker_volumes\\models")
		expect(IsBindMount("C:\\docker_volumes\\models:/models")).toBe(true)
	})
})
