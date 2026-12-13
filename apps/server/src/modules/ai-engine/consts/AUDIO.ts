/**
 * Image processing pipelines extracted from ai-docker.rest
 * These represent the available image processing endpoints
 */

/**
 * Available image processing tasks
 */
export enum AUDIO_TASK {
	AUDIO_CLASSIFICATION = "audio-classification",
	AUTOMATIC_SPEECH_RECOGNITION = "automatic-speech-recognition",
	/** Who spoke when, with the transcript of each turn */
	SPEAKER_DIARIZATION = "speaker-diarization",
}
