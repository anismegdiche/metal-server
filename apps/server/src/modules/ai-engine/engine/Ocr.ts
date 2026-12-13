//
//
//
import { Logger } from "@metal/logger"
import { StringUtils } from "@metal/utils"
import axios, { type AxiosResponse } from "axios"
import { merge } from "lodash-es"
//
import { Assert } from "../../../utils/Assert"
import { LangUtils } from "../../../utils/LangUtils"
import { ConfigManager } from "../../core/ConfigManager"
import type { U__server_ai_engines } from "../../core/types/U__server"
import { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { postWithRetry } from "../aiHttpRetry"
import { absAiEngine } from "../base/absAiEngine"
import type { IAiEngine } from "../base/IAiEngine"
import { OCR_LANG, OCR_LANG_ISO, OCR_TASK } from "../consts/OCR"
import { OcrDockerService, OcrHandwritingDockerService } from "../docker-services/OcrDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_ocr_image_to_string_Params,
	U__plans_plan_run_ai_ocr_Params,
} from "../types/U__plans_plan_run_ai_ocr_Params"

//
const OCR_DEFAULT_HEADERS = {
	headers: {
		"Content-Type": "application/octet-stream",
	},
}

//
export class Ocr extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.OCR
	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}

	DEFAULT: U__plans_plan_run_ai_ocr_Params = {
		task: OCR_TASK.IMAGE_TO_STRING,
		params: {
			lang: OCR_LANG_ISO.ENG,
		},
	}

	async _postOcrData(_url: string, data: string): Promise<AxiosResponse> {
		const to = this.getRetryTimeouts()
		return postWithRetry(
			() =>
				axios.post(_url, Buffer.from(data, "base64"), {
					...OCR_DEFAULT_HEADERS,
					timeout: to.requestTimeoutMs,
				}),
			to,
			this.InstanceName,
		)
	}

	@Logger.LogFunction()
	async Prepare() {
		this.AiDockerService = {
			[AI_ENGINE.OCR]: OcrDockerService,
			[`${AI_ENGINE.OCR}-${OCR_TASK.HANDWRITING_TO_STRING}`]: OcrHandwritingDockerService,
		}

		this.RunTask = {
			[OCR_TASK.IMAGE_TO_STRING]: async (args: TAiArguments) => await this.ImageToString(args),
			[OCR_TASK.HANDWRITING_TO_STRING]: async (args: TAiArguments) => await this.HandwritingToString(args),
		}
	}

	@Logger.LogFunction()
	async Init(aiName: string, aiConfig: T__ai_engines_ai_engine): Promise<void> {
		// Tesseract (image-to-string) keeps the historical `ocr` instance; other tasks have their own service
		this.InstanceName = aiName === `${AI_ENGINE.OCR}-${OCR_TASK.HANDWRITING_TO_STRING}` ? aiName : this.AiEngineName
		this.InstanceConfig = aiConfig
		this.InstanceCommonConfig = ConfigManager.Get<U__server_ai_engines>("server.ai-engines")
		this.InstanceApiUrl = StringUtils.Url(aiConfig.url || this.InstanceCommonConfig["engines-url"], this.InstanceName)

		await this.Prepare()
		await AiDocker.StartService({
			InstanceName: this.InstanceName,
			...(this.AiDockerService[this.InstanceName] as TAiDockerService),
		})
		Logger.Debug(`${Logger.Out} Successfully initialized Ocr instance '${this.InstanceName}'`)
	}

	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const _args: U__plans_plan_run_ai_ocr_Params = merge(this.DEFAULT, args)
		const { task } = _args

		Assert.Condition(Object.values(OCR_TASK).includes(task as OCR_TASK), `Invalid ocr task: ${task}`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const out: TAiOutput[] = []
		for (const a of argsList) out.push(await this.Run(a))
		return out
	}

	@Logger.LogFunction(true)
	async ImageToString(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { task, params } = args as U__plans_plan_run_ai_ocr_image_to_string_Params

		Assert.Var(data, "data is required")

		const _url = StringUtils.Url(
			this.InstanceApiUrl,
			task,
			`?lang=${LangUtils.Convert(params?.lang, OCR_LANG_ISO, OCR_LANG)}`,
		)

		return this._postOcrData(_url, data as string).then((response) => {
			const ocr = {
				text: response.data.text,
				lang: LangUtils.Convert(response.data.language, OCR_LANG, OCR_LANG_ISO),
			}

			return {
				ocr,
			}
		})
	}

	@Logger.LogFunction(true)
	async HandwritingToString(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args

		Assert.Var(data, "data is required")

		return this._postData(data).then((response) => {
			const { text, lines } = response.data.result
			return {
				ocr: {
					text: (text ?? "").trim(),
					lines: lines ?? [],
				},
			}
		})
	}
}
