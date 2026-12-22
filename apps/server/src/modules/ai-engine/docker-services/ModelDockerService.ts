import { AiEngine } from "../AiEngine"
//
//
//
import { AI_ENGINE } from "../@consts"
import { AUDIO_TASK } from "../consts/AUDIO"
import { DATA_TASK } from "../consts/DATA"
import { DOCKER } from "../consts/DOCKER"
import { DOCUMENT_TASK } from "../consts/DOCUMENT"
import { TEXT_TASK } from "../consts/TEXT"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

//
// Model images: libraries (and shared weights) that services build FROM.
// ImageName must match the FROM line of the dependent service Dockerfiles.

/** GLiClass stack (transformers v5), FROM base-text */
export const GliClassDockerService: TAiDockerService = {
	Name: "model-gliclass",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-model-gliclass:1.0.0`,
	ImageContext: AiEngineImageContext(["model/gliclass"]),
	Dockerfile: "model/gliclass/Dockerfile",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

/** sentence-transformers + paraphrase-multilingual-MiniLM-L12-v2 weights, FROM base-text */
export const SentenceTransformersDockerService: TAiDockerService = {
	Name: "model-sentence-transformers",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-model-sentence-transformers:1.0.0`,
	ImageContext: AiEngineImageContext(["model/sentence-transformers"]),
	Dockerfile: "model/sentence-transformers/Dockerfile",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

/** GLiNER + multilingual PII weights, FROM base-text */
export const GlinerDockerService: TAiDockerService = {
	Name: "model-gliner",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-model-gliner:1.0.0`,
	ImageContext: AiEngineImageContext(["model/gliner"]),
	Dockerfile: "model/gliner/Dockerfile",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

/** Docling + layout / table / OCR weights, FROM base-image */
export const DoclingDockerService: TAiDockerService = {
	Name: "model-docling",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-model-docling:1.0.0`,
	ImageContext: AiEngineImageContext(["model/docling"]),
	Dockerfile: "model/docling/Dockerfile",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

/** faster-whisper + small int8 weights, FROM base-audio */
export const WhisperDockerService: TAiDockerService = {
	Name: "model-whisper",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-model-whisper:1.0.0`,
	ImageContext: AiEngineImageContext(["model/whisper"]),
	Dockerfile: "model/whisper/Dockerfile",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

/** All model images, in build order */
export const ModelDockerServices: TAiDockerService[] = [
	GliClassDockerService,
	SentenceTransformersDockerService,
	GlinerDockerService,
	DoclingDockerService,
	WhisperDockerService,
]

/** `<engine>-<task>` → model image its service builds FROM */
export const MODEL_IMAGE_BY_AI_TASK: Readonly<Record<string, TAiDockerService>> = {
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.ZERO_SHOT_CLASSIFICATION_XX}`]: GliClassDockerService,
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.ZERO_SHOT_CLASSIFICATION_EN}`]: GliClassDockerService,
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.SIMILARITY}`]: SentenceTransformersDockerService,
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.FEW_SHOT_CLASSIFICATION}`]: SentenceTransformersDockerService,
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.PII_DETECTION}`]: GlinerDockerService,
	[`${AI_ENGINE.TEXT}-${TEXT_TASK.ENTITY_EXTRACTION}`]: GlinerDockerService,
	[`${AI_ENGINE.DATA}-${DATA_TASK.COLUMN_TYPE_DETECTION}`]: GlinerDockerService,
	[`${AI_ENGINE.DOCUMENT}-${DOCUMENT_TASK.PARSING}`]: DoclingDockerService,
	[`${AI_ENGINE.DOCUMENT}-${DOCUMENT_TASK.TABLE_EXTRACTION}`]: DoclingDockerService,
	[`${AI_ENGINE.AUDIO}-${AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION}`]: WhisperDockerService,
	[`${AI_ENGINE.AUDIO}-${AUDIO_TASK.SPEAKER_DIARIZATION}`]: WhisperDockerService,
}

/**
 * Model images needed by the given `<engine>-<task>` keys, in build order (each one once).
 * They must be built after the base images and before the services.
 */
export function ModelDockerServicesFor(aiTasks: string[]): TAiDockerService[] {
	const needed = new Set(aiTasks.map((aiTask) => MODEL_IMAGE_BY_AI_TASK[aiTask]).filter(Boolean))
	return ModelDockerServices.filter((service) => needed.has(service))
}
