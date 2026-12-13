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
import { DOCUMENT_TASK } from "../consts/DOCUMENT"
import {
	DocumentParsingDockerService,
	DocumentTableExtractionDockerService,
} from "../docker-services/DocumentDockerService"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type {
	U__plans_plan_run_ai_document_Params,
	U__plans_plan_run_ai_document_parsing_Params,
	U__plans_plan_run_ai_document_table_extraction_Params,
} from "../types/U__plans_plan_run_ai_document_Params"

//
/** PDF / scanned image processing (Docling). Input: base64 of a PDF, PNG, JPEG or TIFF file. */
export class Document extends absAiEngine implements IAiEngine {
	AiEngineName = AI_ENGINE.DOCUMENT
	AiDockerService: Record<string, TAiDockerService> = {}
	RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>> = {}
	DEFAULT: U__plans_plan_run_ai_document_Params = {
		task: DOCUMENT_TASK.PARSING,
		params: undefined,
	}

	@Logger.LogFunction()
	async Prepare(): Promise<void> {
		this.AiDockerService = {
			[`${AI_ENGINE.DOCUMENT}-${DOCUMENT_TASK.PARSING}`]: DocumentParsingDockerService,
			[`${AI_ENGINE.DOCUMENT}-${DOCUMENT_TASK.TABLE_EXTRACTION}`]: DocumentTableExtractionDockerService,
		}

		this.RunTask = {
			[DOCUMENT_TASK.PARSING]: async (args: TAiArguments) => await this.Parsing(args),
			[DOCUMENT_TASK.TABLE_EXTRACTION]: async (args: TAiArguments) => await this.TableExtraction(args),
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

		Logger.Debug(`${Logger.Out} Successfully initialized Document instance '${this.InstanceName}'`)
	}

	@Logger.LogFunction(true)
	async Run(args: TAiArguments): Promise<TAiOutput> {
		const { task } = merge({}, this.DEFAULT, args) as U__plans_plan_run_ai_document_Params

		Assert.Condition(Object.values(DOCUMENT_TASK).includes(task as DOCUMENT_TASK), `Invalid document task: ${task}`)

		await this.WaitHealthy()
		return this.RunTask[task]!(args)
	}

	// one document per request: a batch is sequential
	override async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const out: TAiOutput[] = []
		for (const a of argsList) out.push(await this.Run(a))
		return out
	}

	@Logger.LogFunction(true)
	async Parsing(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_document_parsing_Params

		Assert.Var(data, "data is required")

		const _params = omitBy({ format: params?.format, ocr: params?.ocr, max_pages: params?.["max-pages"] }, isUndefined)

		return this._postData(data, _params).then((response) => {
			const { content, pages, tables } = response.data.result
			return { document: { content, pages, tables } }
		})
	}

	@Logger.LogFunction(true)
	async TableExtraction(args: TAiArguments): Promise<TAiOutput> {
		const { data } = args
		const { params } = args as U__plans_plan_run_ai_document_table_extraction_Params

		Assert.Var(data, "data is required")

		const _params = omitBy({ ocr: params?.ocr, max_pages: params?.["max-pages"] }, isUndefined)

		return this._postData(data, _params).then((response) => {
			const tables = response.data.result ?? []
			return { tables }
		})
	}
}
