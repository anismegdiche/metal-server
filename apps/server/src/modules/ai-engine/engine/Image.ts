//
//
//

import { Logger } from "@metal/logger"
import { isUndefined, merge, omitBy } from "lodash-es"
//
import { Assert } from "../../../utils/Assert"
import { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { absAiEngine } from "../base/absAiEngine"
import type { IAiEngine } from "../base/IAiEngine"
import { IMAGE_TASK } from "../consts/IMAGE"
import {
	ImageAnonymizationDockerService,
	ImageBarcodeReadingDockerService,
	ImageImageClassificationDockerService,
	ImageImageSegmentationDockerService,
	ImageImageToTextDockerService,
	ImageObjectDetectionDockerService,
	ImageVisualQuestionAnsweringDockerService,
	ImageZeroShotClassificationDockerService,
} from "../docker-services/ImageDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_image_anonymization_Params,
	U__plans_plan_run_ai_image_barcode_reading_Params,
	U__plans_plan_run_ai_image_image_classification_Params,
	U__plans_plan_run_ai_image_image_segmentation_Params,
	U__plans_plan_run_ai_image_image_to_text_Params,
	U__plans_plan_run_ai_image_object_detection_Params,
	U__plans_plan_run_ai_image_Params,
	U__plans_plan_run_ai_image_visual_question_answering_Params,
	U__plans_plan_run_ai_image_zero_shot_classification_Params,
} from "../types/U__plans_plan_run_ai_image_Params"

//
export class Image extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.IMAGE
	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}
	DEFAULT: U__plans_plan_run_ai_image_Params = {
		task: IMAGE_TASK.IMAGE_CLASSIFICATION,
		params: undefined,
	}

	@Logger.LogFunction()
	async Prepare(): Promise<void> {
		this.AiDockerService = {
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.IMAGE_CLASSIFICATION}`]: ImageImageClassificationDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.IMAGE_SEGMENTATION}`]: ImageImageSegmentationDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.IMAGE_TO_TEXT}`]: ImageImageToTextDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.OBJECT_DETECTION}`]: ImageObjectDetectionDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.VISUAL_QUESTION_ANSWERING}`]: ImageVisualQuestionAnsweringDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.ZERO_SHOT_CLASSIFICATION}`]: ImageZeroShotClassificationDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.BARCODE_READING}`]: ImageBarcodeReadingDockerService,
			[`${AI_ENGINE.IMAGE}-${IMAGE_TASK.ANONYMIZATION}`]: ImageAnonymizationDockerService,
		}

		this.RunTask = {
			[IMAGE_TASK.IMAGE_CLASSIFICATION]: async (args: TAiArguments) => await this.ImageClassification(args),
			[IMAGE_TASK.IMAGE_SEGMENTATION]: async (args: TAiArguments) => await this.ImageSegmentation(args),
			[IMAGE_TASK.IMAGE_TO_TEXT]: async (args: TAiArguments) => await this.ImageToText(args),
			[IMAGE_TASK.OBJECT_DETECTION]: async (args: TAiArguments) => await this.ObjectDetection(args),
			[IMAGE_TASK.VISUAL_QUESTION_ANSWERING]: async (args: TAiArguments) => await this.VisualQuestionAnswering(args),
			[IMAGE_TASK.ZERO_SHOT_CLASSIFICATION]: async (args: TAiArguments) => await this.ZeroShotClassification(args),
			[IMAGE_TASK.BARCODE_READING]: async (args: TAiArguments) => await this.BarcodeReading(args),
			[IMAGE_TASK.ANONYMIZATION]: async (args: TAiArguments) => await this.Anonymization(args),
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

		Logger.Debug(`${Logger.Out} Successfully initialized Image instance '${this.InstanceName}'`)
	}

	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const _args: U__plans_plan_run_ai_image_Params = merge(this.DEFAULT, args)
		const { task } = _args

		Assert.Condition(Object.values(IMAGE_TASK).includes(task as IMAGE_TASK), `Invalid image task: ${task}`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const out: TAiOutput[] = []
		for (const a of argsList) out.push(await this.Run(a))
		return out
	}

	@Logger.LogFunction(true)
	async ImageClassification(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_image_classification_Params

		Assert.Var(data, "data is required")

		return this._postData(data, params).then((response) => {
			const objects = response.data.result
			return {
				objects,
			}
		})
	}

	@Logger.LogFunction(true)
	async ImageSegmentation(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_image_segmentation_Params

		Assert.Var(data, "data is required")

		return this._postData(data, params).then((response) => {
			const masks = response.data?.masks
			return {
				masks,
			}
		})
	}

	@Logger.LogFunction(true)
	async ImageToText(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_image_to_text_Params

		Assert.Var(data, "data is required")

		return this._postData(data, params).then((response) => {
			const result: string = response.data.result[0].generated_text
			return {
				text: result.trim(),
			}
		})
	}

	@Logger.LogFunction(true)
	async ObjectDetection(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_object_detection_Params

		Assert.Var(data, "data is required")

		return this._postData(data, params).then((response) => {
			const objects = response.data.result
			return {
				objects,
			}
		})
	}

	@Logger.LogFunction(true)
	async VisualQuestionAnswering(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_visual_question_answering_Params

		Assert.Var(data, "data is required")
		Assert.Var(params.question, "params.question is required")

		return this._postData(data, params).then((response) => {
			const answers = response.data.result
			return {
				answers,
			}
		})
	}

	@Logger.LogFunction(true)
	async ZeroShotClassification(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_zero_shot_classification_Params

		Assert.Var(data, "data is required")
		Assert.Var(params?.labels, "params.labels is required")

		const _params = omitBy({ labels: params.labels, template: params.template }, isUndefined)

		return this._postData(data, _params).then((response) => {
			const result = response.data.result as Array<{ label: string; score: number }>
			// same shape as text zero-shot: { label: score }, best first
			const zeroshot = Object.fromEntries(result.map((item) => [item.label, Math.max(0, item.score)]))
			return { zeroshot }
		})
	}

	@Logger.LogFunction(true)
	async BarcodeReading(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_barcode_reading_Params

		Assert.Var(data, "data is required")

		const _params = omitBy({ formats: params?.formats }, isUndefined)

		return this._postData(data, _params).then((response) => {
			const barcodes = response.data.result ?? []
			return { barcodes }
		})
	}

	@Logger.LogFunction(true)
	async Anonymization(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_image_anonymization_Params

		Assert.Var(data, "data is required")

		const _params = omitBy({ method: params?.method, threshold: params?.threshold, format: params?.format }, isUndefined)

		return this._postData(data, _params).then((response) => {
			const { image, faces } = response.data.result
			return { anonymization: { image, faces: faces ?? [] } }
		})
	}
}
