//

//

//



import { AiEngine } from "../AiEngine"

import { DOCKER } from "../consts/DOCKER"

import type { TAiDockerService } from "../types/TAiDockerService"

import { AiEngineImageContext } from "./AiEngineImageContext"



//

export const TextEmotionDetectionDockerService: TAiDockerService = {

	Name: "text-emotion-detection-en",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-emotion-detection-en:1.0.0`,

	ImageContext: AiEngineImageContext(["text/emotion-detection-en", "worker_common.py"]),

	Dockerfile: "text/emotion-detection-en/Dockerfile",

	InternalUrl: "/text-emotion-detection-en",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextKeywordExtractionDockerService: TAiDockerService = {

	Name: "text-keyword-extraction-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-keyword-extraction-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/keyword-extraction-xx", "worker_common.py"]),

	Dockerfile: "text/keyword-extraction-xx/Dockerfile",

	InternalUrl: "/text-keyword-extraction-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextLanguageDetectionDockerService: TAiDockerService = {

	Name: "text-language-detection-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-language-detection-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/language-detection-xx", "worker_common.py"]),

	Dockerfile: "text/language-detection-xx/Dockerfile",

	InternalUrl: "/text-language-detection-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextQuestionAnsweringDockerService: TAiDockerService = {

	Name: "text-question-answering-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-question-answering-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/question-answering-xx", "worker_common.py"]),

	Dockerfile: "text/question-answering-xx/Dockerfile",

	InternalUrl: "/text-question-answering-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextSimilarityDockerService: TAiDockerService = {

	Name: "text-similarity-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-similarity-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/similarity-xx", "worker_common.py"]),

	Dockerfile: "text/similarity-xx/Dockerfile",

	InternalUrl: "/text-similarity-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextSentimentAnalysisDockerService: TAiDockerService = {

	Name: "text-sentiment-analysis-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-sentiment-analysis-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/sentiment-analysis-xx", "worker_common.py"]),

	Dockerfile: "text/sentiment-analysis-xx/Dockerfile",

	InternalUrl: "/text-sentiment-analysis-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextSummarizationDockerService: TAiDockerService = {

	Name: "text-summarization-en",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-summarization-en:1.0.0`,

	ImageContext: AiEngineImageContext(["text/summarization-en", "worker_common.py"]),

	Dockerfile: "text/summarization-en/Dockerfile",

	InternalUrl: "/text-summarization-en",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextToxicityDetectionDockerService: TAiDockerService = {

	Name: "text-toxicity-detection-en",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-toxicity-detection-en:1.0.0`,

	ImageContext: AiEngineImageContext(["text/toxicity-detection-en", "worker_common.py"]),

	Dockerfile: "text/toxicity-detection-en/Dockerfile",

	InternalUrl: "/text-toxicity-detection-en",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextTranslationDockerService: TAiDockerService = {

	Name: "text-translation-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-translation-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/translation-xx", "worker_common.py"]),

	Dockerfile: "text/translation-xx/Dockerfile",

	InternalUrl: "/text-translation-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextZeroShotClassificationXXDockerService: TAiDockerService = {

	Name: "text-zero-shot-classification-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-zero-shot-classification-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/zero-shot-classification-xx", "worker_common.py"]),

	Dockerfile: "text/zero-shot-classification-xx/Dockerfile",

	InternalUrl: "/text-zero-shot-classification-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextZeroShotClassificationENDockerService: TAiDockerService = {

	Name: "text-zero-shot-classification-en",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-zero-shot-classification-en:1.0.0`,

	ImageContext: AiEngineImageContext(["text/zero-shot-classification-en", "worker_common.py"]),

	Dockerfile: "text/zero-shot-classification-en/Dockerfile",

	InternalUrl: "/text-zero-shot-classification-en",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextPiiDetectionDockerService: TAiDockerService = {

	Name: "text-pii-detection-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-pii-detection-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/pii-detection-xx", "model/gliner/gliner_common.py", "worker_common.py"]),

	Dockerfile: "text/pii-detection-xx/Dockerfile",

	InternalUrl: "/text-pii-detection-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextEntityExtractionDockerService: TAiDockerService = {

	Name: "text-entity-extraction-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-entity-extraction-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/entity-extraction-xx", "model/gliner/gliner_common.py", "worker_common.py"]),

	Dockerfile: "text/entity-extraction-xx/Dockerfile",

	InternalUrl: "/text-entity-extraction-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextStructuredExtractionDockerService: TAiDockerService = {

	Name: "text-structured-extraction-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-structured-extraction-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/structured-extraction-xx", "worker_common.py"]),

	Dockerfile: "text/structured-extraction-xx/Dockerfile",

	InternalUrl: "/text-structured-extraction-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextFewShotClassificationDockerService: TAiDockerService = {

	Name: "text-few-shot-classification-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-few-shot-classification-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/few-shot-classification-xx", "worker_common.py"]),

	Dockerfile: "text/few-shot-classification-xx/Dockerfile",

	InternalUrl: "/text-few-shot-classification-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextAddressParsingDockerService: TAiDockerService = {

	Name: "text-address-parsing-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-address-parsing-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/address-parsing-xx", "worker_common.py"]),

	Dockerfile: "text/address-parsing-xx/Dockerfile",

	InternalUrl: "/text-address-parsing-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}



export const TextValueNormalizationDockerService: TAiDockerService = {

	Name: "text-value-normalization-xx",

	Port: 5000,

	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-text-value-normalization-xx:1.0.0`,

	ImageContext: AiEngineImageContext(["text/value-normalization-xx", "worker_common.py"]),

	Dockerfile: "text/value-normalization-xx/Dockerfile",

	InternalUrl: "/text-value-normalization-xx",


	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const TextDockerServices: TAiDockerService[] = [
	TextEmotionDetectionDockerService,
	TextKeywordExtractionDockerService,
	TextLanguageDetectionDockerService,
	TextQuestionAnsweringDockerService,
	TextSimilarityDockerService,
	TextSentimentAnalysisDockerService,
	TextSummarizationDockerService,
	TextToxicityDetectionDockerService,
	TextTranslationDockerService,
	TextZeroShotClassificationXXDockerService,
	TextZeroShotClassificationENDockerService,
	TextPiiDetectionDockerService,
	TextEntityExtractionDockerService,
	TextStructuredExtractionDockerService,
	TextFewShotClassificationDockerService,
	TextAddressParsingDockerService,
	TextValueNormalizationDockerService,
]
