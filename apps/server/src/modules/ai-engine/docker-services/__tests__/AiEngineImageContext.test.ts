//
//
//

import { afterEach, describe, expect, it } from "vitest"
import { ServerCore } from "../../../core/ServerCore"
import { AiEngineImageContext } from "../AiEngineImageContext"

//
const ORIGINAL_WORKSPACE_PATH = ServerCore.WorkspacePath

describe("AiEngineImageContext", () => {
	afterEach(() => {
		ServerCore.WorkspacePath = ORIGINAL_WORKSPACE_PATH
	})

	it("should expose context as a lazy getter instead of a computed string", () => {
		// Arrange / Act
		const imageContext = AiEngineImageContext(["base/text"])

		// Assert
		expect(Object.getOwnPropertyDescriptor(imageContext, "context")?.get).toBeTypeOf("function")
		expect(imageContext.src).toEqual(["base/text", "model_bootstrap.sh", "download_hf_model.py"])
	})

	it("should resolve the shared services context when read, not when created", () => {
		// Arrange
		ServerCore.WorkspacePath = "C:/first-workspace"
		const imageContext = AiEngineImageContext(["base/text"])

		// Act
		const firstContext = imageContext.context
		ServerCore.WorkspacePath = "C:/second-workspace"

		// Assert
		expect(firstContext).toBe("C:/first-workspace/.docker/ai-engines/services")
		expect(imageContext.context).toBe("C:/second-workspace/.docker/ai-engines/services")
	})

	it("should keep the src untouched", () => {
		// Arrange
		ServerCore.WorkspacePath = "C:/workspace"

		// Act
		const imageContext = AiEngineImageContext(["ocr", "worker_common.py"])

		// Assert
		expect(imageContext.context).toBe("C:/workspace/.docker/ai-engines/services")
		expect(imageContext.src).toEqual(["ocr", "worker_common.py", "model_bootstrap.sh", "download_hf_model.py"])
	})

	it("should load every docker service definition without reading the workspace path eagerly", async () => {
		// Arrange
		ServerCore.WorkspacePath = "C:/workspace"

		// Act
		const [base, audio, image, ocr, text] = await Promise.all([
			import("../BaseDockerService"),
			import("../AudioDockerService"),
			import("../ImageDockerService"),
			import("../OcrDockerService"),
			import("../TextDockerService"),
		])

		// Assert
		expect(base.BaseTextDockerService.Name).toBe("base-text")
		expect(audio.AudioAudioClassificationDockerService.Name).toBe("audio-audio-classification")
		expect(image.ImageImageClassificationDockerService.Name).toBe("image-image-classification")
		expect(ocr.OcrDockerService.Name).toBe("ocr")
		expect(text.TextEmotionDetectionDockerService.Name).toBe("text-emotion-detection-en")
		expect(base.BaseTextDockerService.ImageContext?.context).toBe("C:/workspace/.docker/ai-engines/services")
	})

	it("should nest the OCR Dockerfile inside the shared services context", async () => {
		// Arrange
		ServerCore.WorkspacePath = "C:/workspace"

		// Act
		const { OcrDockerService } = await import("../OcrDockerService")

		// Assert
		expect(OcrDockerService.Dockerfile).toBe("ocr/dockerfile")
		expect(OcrDockerService.ImageContext?.src).toEqual([
			"ocr",
			"worker_common.py",
			"model_bootstrap.sh",
			"download_hf_model.py",
		])
	})
})
