//
//
//

import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

//

export const AudioAudioClassificationDockerService: TAiDockerService = {
	Name: "audio-audio-classification",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-audio-audio-classification:1.0.0`,
	ImageContext: AiEngineImageContext(["audio/audio-classification", "worker_common.py"]),
	Dockerfile: "audio/audio-classification/Dockerfile",
	InternalUrl: "/audio-audio-classification",
}

export const AudioAutomaticSpeechRecognitionDockerService: TAiDockerService = {
	Name: "audio-automatic-speech-recognition",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-audio-automatic-speech-recognition:1.0.0`,
	ImageContext: AiEngineImageContext(["audio/automatic-speech-recognition", "worker_common.py"]),
	Dockerfile: "audio/automatic-speech-recognition/Dockerfile",
	InternalUrl: "/audio-automatic-speech-recognition",
}

export const AudioSpeakerDiarizationDockerService: TAiDockerService = {
	Name: "audio-speaker-diarization",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-audio-speaker-diarization:1.0.0`,
	ImageContext: AiEngineImageContext(["audio/speaker-diarization", "worker_common.py"]),
	Dockerfile: "audio/speaker-diarization/Dockerfile",
	InternalUrl: "/audio-speaker-diarization",
}
