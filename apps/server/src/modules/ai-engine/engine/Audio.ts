//
//
//

import { Logger } from "@metal/logger"
import { isUndefined, merge, omitBy } from "lodash-es"
//
import { Assert } from "../../../utils/Assert"
import { HttpErrorInternalServerError } from "../../errors/HttpErrors"
import { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { absAiEngine } from "../base/absAiEngine"
import type { IAiEngine } from "../base/IAiEngine"
import { AUDIO_TASK } from "../consts/AUDIO"
import {
	AudioAudioClassificationDockerService,
	AudioAutomaticSpeechRecognitionDockerService,
	AudioSpeakerDiarizationDockerService,
} from "../docker-services/AudioDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_audio_Params,
	U__plans_plan_run_ai_audio_speaker_diarization_Params,
} from "../types/U__plans_plan_run_ai_audio_Params"

//
export class Audio extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.AUDIO

	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}

	DEFAULT: U__plans_plan_run_ai_audio_Params = {
		task: AUDIO_TASK.AUDIO_CLASSIFICATION,
		params: undefined,
	}

	@Logger.LogFunction()
	async Prepare() {
		this.AiDockerService = {
			[`${AI_ENGINE.AUDIO}-${AUDIO_TASK.AUDIO_CLASSIFICATION}`]: AudioAudioClassificationDockerService,
			[`${AI_ENGINE.AUDIO}-${AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION}`]: AudioAutomaticSpeechRecognitionDockerService,
			[`${AI_ENGINE.AUDIO}-${AUDIO_TASK.SPEAKER_DIARIZATION}`]: AudioSpeakerDiarizationDockerService,
		}

		this.RunTask = {
			[AUDIO_TASK.AUDIO_CLASSIFICATION]: async (args: TAiArguments) => await this.AudioClassification(args),
			[AUDIO_TASK.AUTOMATIC_SPEECH_RECOGNITION]: async (args: TAiArguments) => await this.AutomaticSpeechRecognition(args),
			[AUDIO_TASK.SPEAKER_DIARIZATION]: async (args: TAiArguments) => await this.SpeakerDiarization(args),
		}
	}

	@Logger.LogFunction()
	async Init(aiName: string, aiConfig: T__ai_engines_ai_engine): Promise<void> {
		await super.Init(aiName, aiConfig)
		await this.Prepare()
		await AiDocker.StartService({
			InstanceName: aiName,
			...(this.AiDockerService[this.InstanceName] as TAiDockerService),
		})

		Logger.Debug(`${Logger.Out} Successfully initialized Audio instance '${this.InstanceName}'`)
	}

	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const _args: U__plans_plan_run_ai_audio_Params = merge(this.DEFAULT, args)
		const { task } = _args

		Assert.Condition(Object.values(AUDIO_TASK).includes(task as AUDIO_TASK), `Invalid audio task: ${task}`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const out: TAiOutput[] = []
		for (const a of argsList) out.push(await this.Run(a))
		return out
	}

	@Logger.LogFunction(true)
	async AudioClassification(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_audio_Params

		Assert.Var(data, "data is required")

		// dictionary to map acronyms -> full names
		const labelMap: { [x: string]: string } = {
			hap: "happy",
			sad: "sad",
			neu: "neutral",
			ang: "angry",
		}

		return this._postData(data, params).then((response) => {
			if (response.data.result === undefined) {
				Logger.Error(`Audio processing failed: ${response.data.message}`)
				throw new HttpErrorInternalServerError(`Audio processing failed: ${response.data.message}`)
			}

			const emotion = response.data.result.reduce((obj: { [x: string]: any }, item: { label: string; score: number }) => {
				const fullName: string = labelMap[item.label] || item.label // fallback to acronym if not found
				obj[fullName] = item.score
				return obj
			}, {})

			return { emotion }
		})

		// response :
		// {
		//     emotion : {
		//         neutral: 0.5449906587600708,
		//         happy: 0.24226616322994232,
		//         angry: 0.17592576146125793,
		//         sad: 0.03681737929582596
		//     }
		// }
	}

	@Logger.LogFunction(true)
	async AutomaticSpeechRecognition(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_audio_Params

		return this._postData(data, params).then((response) => {
			return {
				text: response.data.result.text.trim(),
			}
		})
	}

	@Logger.LogFunction(true)
	async SpeakerDiarization(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_audio_speaker_diarization_Params

		Assert.Var(data, "data is required")

		const _params = omitBy(
			{ speakers: params?.speakers, max_speakers: params?.["max-speakers"], language: params?.language },
			isUndefined,
		)

		return this._postData(data, _params).then((response) => {
			const { segments, speakers, language } = response.data.result
			return {
				diarization: {
					segments: (segments ?? []).map((segment: { text?: string }) => ({
						...segment,
						text: (segment.text ?? "").trim(),
					})),
					speakers,
					language,
				},
			}
		})
	}
}
