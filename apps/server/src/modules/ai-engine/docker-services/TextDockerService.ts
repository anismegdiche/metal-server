//
//
//

import { AiEngine } from "../AiEngine"
import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

//
export const TextEmotionDetectionDockerService: TAiDockerService = {
	Name: "text-emotion-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-emotion-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["text/emotion-detection", "worker_common.py"]),
	Dockerfile: "text/emotion-detection/Dockerfile",
	InternalUrl: "/text-emotion-detection",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextKeywordExtractionDockerService: TAiDockerService = {
	Name: "text-keyword-extraction",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-keyword-extraction:1.0.0`,
	ImageContext: AiEngineImageContext(["text/keyword-extraction", "worker_common.py"]),
	Dockerfile: "text/keyword-extraction/Dockerfile",
	InternalUrl: "/text-keyword-extraction",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextLanguageDetectionDockerService: TAiDockerService = {
	Name: "text-language-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-language-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["text/language-detection", "worker_common.py"]),
	Dockerfile: "text/language-detection/Dockerfile",
	InternalUrl: "/text-language-detection",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextQuestionAnsweringDockerService: TAiDockerService = {
	Name: "text-question-answering",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-question-answering:1.0.0`,
	ImageContext: AiEngineImageContext(["text/question-answering", "worker_common.py"]),
	Dockerfile: "text/question-answering/Dockerfile",
	InternalUrl: "/text-question-answering",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextSimilarityDockerService: TAiDockerService = {
	Name: "text-similarity",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-similarity:1.0.0`,
	ImageContext: AiEngineImageContext(["text/similarity", "worker_common.py"]),
	Dockerfile: "text/similarity/Dockerfile",
	InternalUrl: "/text-similarity",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextSentimentAnalysisDockerService: TAiDockerService = {
	Name: "text-sentiment-analysis",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-sentiment-analysis:1.0.0`,
	ImageContext: AiEngineImageContext(["text/sentiment-analysis", "worker_common.py"]),
	Dockerfile: "text/sentiment-analysis/Dockerfile",
	InternalUrl: "/text-sentiment-analysis",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextSummarizationDockerService: TAiDockerService = {
	Name: "text-summarization",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-summarization:1.0.0`,
	ImageContext: AiEngineImageContext(["text/summarization", "worker_common.py"]),
	Dockerfile: "text/summarization/Dockerfile",
	InternalUrl: "/text-summarization",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextTokenClassificationDockerService: TAiDockerService = {
	Name: "text-ner",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-ner:1.0.0`,
	ImageContext: AiEngineImageContext(["text/ner", "worker_common.py"]),
	Dockerfile: "text/ner/Dockerfile",
	InternalUrl: "/text-ner",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextToxicityDetectionDockerService: TAiDockerService = {
	Name: "text-toxicity-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-toxicity-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["text/toxicity-detection", "worker_common.py"]),
	Dockerfile: "text/toxicity-detection/Dockerfile",
	InternalUrl: "/text-toxicity-detection",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextTranslationDockerService: TAiDockerService = {
	Name: "text-translation",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-translation:1.0.0`,
	ImageContext: AiEngineImageContext(["text/translation", "worker_common.py"]),
	Dockerfile: "text/translation/Dockerfile",
	InternalUrl: "/text-translation",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextZeroShotClassificationXXDockerService: TAiDockerService = {
	Name: "text-zero-shot-classification-xx",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-zero-shot-classification-xx:1.0.0`,
	ImageContext: AiEngineImageContext(["text/zero-shot-classification-xx", "worker_common.py"]),
	Dockerfile: "text/zero-shot-classification-xx/Dockerfile",
	InternalUrl: "/text-zero-shot-classification-xx",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextZeroShotClassificationENDockerService: TAiDockerService = {
	Name: "text-zero-shot-classification-en",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-zero-shot-classification-en:1.0.0`,
	ImageContext: AiEngineImageContext(["text/zero-shot-classification-en", "worker_common.py"]),
	Dockerfile: "text/zero-shot-classification-en/Dockerfile",
	InternalUrl: "/text-zero-shot-classification-en",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextPiiDetectionDockerService: TAiDockerService = {
	Name: "text-pii-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-pii-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["text/pii-detection", "worker_common.py"]),
	Dockerfile: "text/pii-detection/Dockerfile",
	InternalUrl: "/text-pii-detection",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextEntityExtractionDockerService: TAiDockerService = {
	Name: "text-entity-extraction",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-entity-extraction:1.0.0`,
	ImageContext: AiEngineImageContext(["text/entity-extraction", "worker_common.py"]),
	Dockerfile: "text/entity-extraction/Dockerfile",
	InternalUrl: "/text-entity-extraction",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextStructuredExtractionDockerService: TAiDockerService = {
	Name: "text-structured-extraction",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-structured-extraction:1.0.0`,
	ImageContext: AiEngineImageContext(["text/structured-extraction", "worker_common.py"]),
	Dockerfile: "text/structured-extraction/Dockerfile",
	InternalUrl: "/text-structured-extraction",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextEmbeddingDockerService: TAiDockerService = {
	Name: "text-embedding",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-embedding:1.0.0`,
	ImageContext: AiEngineImageContext(["text/embedding", "worker_common.py"]),
	Dockerfile: "text/embedding/Dockerfile",
	InternalUrl: "/text-embedding",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextFewShotClassificationDockerService: TAiDockerService = {
	Name: "text-few-shot-classification",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-few-shot-classification:1.0.0`,
	ImageContext: AiEngineImageContext(["text/few-shot-classification", "worker_common.py"]),
	Dockerfile: "text/few-shot-classification/Dockerfile",
	InternalUrl: "/text-few-shot-classification",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextAddressParsingDockerService: TAiDockerService = {
	Name: "text-address-parsing",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-address-parsing:1.0.0`,
	ImageContext: AiEngineImageContext(["text/address-parsing", "worker_common.py"]),
	Dockerfile: "text/address-parsing/Dockerfile",
	InternalUrl: "/text-address-parsing",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}

export const TextValueNormalizationDockerService: TAiDockerService = {
	Name: "text-value-normalization",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-value-normalization:1.0.0`,
	ImageContext: AiEngineImageContext(["text/value-normalization", "worker_common.py"]),
	Dockerfile: "text/value-normalization/Dockerfile",
	InternalUrl: "/text-value-normalization",
	get DockerVolume() {
		return [`${AiEngine.modelsPath}/text:/data`]
	},
}
