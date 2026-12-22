//
//
//

import { AiEngine } from "../AiEngine"
import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

export const ImageImageClassificationDockerService: TAiDockerService = {
	Name: "image-image-classification",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-image-classification:1.0.0`,
	ImageContext: AiEngineImageContext(["image/image-classification", "worker_common.py"]),
	Dockerfile: "image/image-classification/Dockerfile",
	InternalUrl: "/image-image-classification",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageImageSegmentationDockerService: TAiDockerService = {
	Name: "image-image-segmentation",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-image-segmentation:1.0.0`,
	ImageContext: AiEngineImageContext(["image/image-segmentation", "worker_common.py"]),
	Dockerfile: "image/image-segmentation/Dockerfile",
	InternalUrl: "/image-image-segmentation",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageImageToTextDockerService: TAiDockerService = {
	Name: "image-image-to-text",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-image-to-text:1.0.0`,
	ImageContext: AiEngineImageContext(["image/image-to-text", "worker_common.py"]),
	Dockerfile: "image/image-to-text/Dockerfile",
	InternalUrl: "/image-image-to-text",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageObjectDetectionDockerService: TAiDockerService = {
	Name: "image-object-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-object-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["image/object-detection", "worker_common.py"]),
	Dockerfile: "image/object-detection/Dockerfile",
	InternalUrl: "/image-object-detection",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageVisualQuestionAnsweringDockerService: TAiDockerService = {
	Name: "image-visual-question-answering",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-visual-question-answering:1.0.0`,
	ImageContext: AiEngineImageContext(["image/visual-question-answering", "worker_common.py"]),
	Dockerfile: "image/visual-question-answering/Dockerfile",
	InternalUrl: "/image-visual-question-answering",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageZeroShotClassificationDockerService: TAiDockerService = {
	Name: "image-zero-shot-classification",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-zero-shot-classification:1.0.0`,
	ImageContext: AiEngineImageContext(["image/zero-shot-classification", "worker_common.py"]),
	Dockerfile: "image/zero-shot-classification/Dockerfile",
	InternalUrl: "/image-zero-shot-classification",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageBarcodeReadingDockerService: TAiDockerService = {
	Name: "image-barcode-reading",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-barcode-reading:1.0.0`,
	ImageContext: AiEngineImageContext(["image/barcode-reading", "worker_common.py"]),
	Dockerfile: "image/barcode-reading/Dockerfile",
	InternalUrl: "/image-barcode-reading",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageAnonymizationDockerService: TAiDockerService = {
	Name: "image-anonymization",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-image-anonymization:1.0.0`,
	ImageContext: AiEngineImageContext(["image/anonymization", "worker_common.py"]),
	Dockerfile: "image/anonymization/Dockerfile",
	InternalUrl: "/image-anonymization",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const ImageDockerServices: TAiDockerService[] = [
	ImageImageClassificationDockerService,
	ImageImageSegmentationDockerService,
	ImageImageToTextDockerService,
	ImageObjectDetectionDockerService,
	ImageVisualQuestionAnsweringDockerService,
	ImageZeroShotClassificationDockerService,
	ImageBarcodeReadingDockerService,
	ImageAnonymizationDockerService,
]
