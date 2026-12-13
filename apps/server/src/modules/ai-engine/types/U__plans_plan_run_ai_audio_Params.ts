//
//
//
import { z } from "zod"
//
import { AUDIO_TASK } from "../consts/AUDIO"

//
export const z_U__plans_plan_run_ai_audio_audio_classification_Params = z.object({
	task: z.literal(AUDIO_TASK.AUDIO_CLASSIFICATION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_audio_automatic_speech_recognition_Params = z.object({
	task: z.literal(AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION),
	params: z.undefined().optional(),
})

export const z_U__plans_plan_run_ai_audio_speaker_diarization_Params = z.object({
	task: z.literal(AUDIO_TASK.SPEAKER_DIARIZATION),
	params: z
		.object({
			// exact number of speakers, when known
			speakers: z.int().min(1).max(20).optional(),
			"max-speakers": z.int().min(1).max(20).optional(),
			// ISO 639-1 (default: detected)
			language: z.string().length(2).optional(),
		})
		.optional(),
})

export const z_U__plans_plan_run_ai_audio_Params = z.discriminatedUnion("task", [
	z_U__plans_plan_run_ai_audio_audio_classification_Params,
	z_U__plans_plan_run_ai_audio_automatic_speech_recognition_Params,
	z_U__plans_plan_run_ai_audio_speaker_diarization_Params,
])

//
export type U__plans_plan_run_ai_audio_audio_classification_Params = z.infer<
	typeof z_U__plans_plan_run_ai_audio_audio_classification_Params
>
export type U__plans_plan_run_ai_audio_automatic_speech_recognition_Params = z.infer<
	typeof z_U__plans_plan_run_ai_audio_automatic_speech_recognition_Params
>
export type U__plans_plan_run_ai_audio_speaker_diarization_Params = z.infer<
	typeof z_U__plans_plan_run_ai_audio_speaker_diarization_Params
>
export type U__plans_plan_run_ai_audio_Params = z.infer<typeof z_U__plans_plan_run_ai_audio_Params>
