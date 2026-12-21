//
//
//

//
import { z_TUrl } from "@metal/types"
import z from "zod"
import { AI_ENGINE } from "../@consts"
import { AUDIO_TASK } from "../consts/AUDIO"
import { DATA_TASK } from "../consts/DATA"
import { DOCUMENT_TASK } from "../consts/DOCUMENT"
import { IMAGE_TASK } from "../consts/IMAGE"
import { OCR_TASK } from "../consts/OCR"
import { TEXT_TASK } from "../consts/TEXT"

//
const ENGINE_TASKS: [AI_ENGINE, Record<string, string>][] = [
	[AI_ENGINE.OCR, OCR_TASK],
	[AI_ENGINE.TEXT, TEXT_TASK],
	[AI_ENGINE.IMAGE, IMAGE_TASK],
	[AI_ENGINE.AUDIO, AUDIO_TASK],
	[AI_ENGINE.DOCUMENT, DOCUMENT_TASK],
	[AI_ENGINE.DATA, DATA_TASK],
]

/** Every `<engine>-<task>` key (e.g. `text-translation-xx`) */
export const AI_ENGINE_TASKS = ENGINE_TASKS.flatMap(([engine, tasks]) =>
	Object.values(tasks).map((task) => `${engine}-${task}`),
) as [string, ...string[]]

export const z_AI_ENGINE_TASK_MATRIX = z.enum(AI_ENGINE_TASKS)

export const z_T__ai_engines_ai_engine = z.object({
	engine: z_AI_ENGINE_TASK_MATRIX,
	model: z.string().optional(),
	url: z_TUrl.optional(),
})
export type AI_ENGINE_TASK_MATRIX = z.infer<typeof z_AI_ENGINE_TASK_MATRIX>
export type T__ai_engines_ai_engine = z.infer<typeof z_T__ai_engines_ai_engine>
