import { AiEngine } from "../AiEngine"
//
//
//

import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

//
export const OcrDockerService: TAiDockerService = {
	Name: "ocr",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-ocr:1.0.0`,
	ImageContext: AiEngineImageContext(["ocr", "worker_common.py"]),
	Dockerfile: "ocr/dockerfile",
	InternalUrl: "/ocr",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

// handwriting recognition (TrOCR), FROM base-image
export const OcrHandwritingDockerService: TAiDockerService = {
	Name: "ocr-handwriting",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-ocr-handwriting:1.0.0`,
	ImageContext: AiEngineImageContext(["ocr/handwriting", "worker_common.py"]),
	Dockerfile: "ocr/handwriting/Dockerfile",
	InternalUrl: "/ocr-handwriting",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const OcrDockerServices: TAiDockerService[] = [
	OcrDockerService,
	OcrHandwritingDockerService,
]
