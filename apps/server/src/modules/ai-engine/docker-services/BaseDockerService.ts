//
//
//
import { AI_ENGINE } from "../@consts"
import { DOCKER } from "../consts/DOCKER"
import { OCR_TASK } from "../consts/OCR"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

//
export const BaseTextDockerService: TAiDockerService = {
	Name: "base-text",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-base-text:1.0.0`,
	ImageContext: AiEngineImageContext(["base/text"]),
	Dockerfile: "base/text/Dockerfile",
}

export const BaseImageDockerService: TAiDockerService = {
	Name: "base-image",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-base-image:1.0.0`,
	ImageContext: AiEngineImageContext(["base/image"]),
	Dockerfile: "base/image/Dockerfile",
}

export const BaseAudioDockerService: TAiDockerService = {
	Name: "base-audio",
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-base-audio:1.0.0`,
	ImageContext: AiEngineImageContext(["base/audio"]),
	Dockerfile: "base/audio/Dockerfile",
}

/** All base images, in build order */
export const BaseDockerServices: TAiDockerService[] = [
	BaseTextDockerService,
	BaseImageDockerService,
	BaseAudioDockerService,
]

/** Engine → base image its services (and model images) build FROM */
const BASE_IMAGE_BY_ENGINE: Readonly<Record<string, TAiDockerService>> = {
	[AI_ENGINE.TEXT]: BaseTextDockerService,
	[AI_ENGINE.DATA]: BaseTextDockerService,
	[AI_ENGINE.IMAGE]: BaseImageDockerService,
	[AI_ENGINE.DOCUMENT]: BaseImageDockerService,
	[AI_ENGINE.AUDIO]: BaseAudioDockerService,
}

/** `<engine>-<task>` exceptions (ocr-image-to-string is a standalone Tesseract image) */
const BASE_IMAGE_BY_AI_TASK: Readonly<Record<string, TAiDockerService>> = {
	[`${AI_ENGINE.OCR}-${OCR_TASK.HANDWRITING_TO_STRING}`]: BaseImageDockerService,
}

/** Base images needed by the given `<engine>-<task>` keys, in build order (each one once) */
export function BaseDockerServicesFor(aiTasks: string[]): TAiDockerService[] {
	const needed = new Set(
		aiTasks
			.map((aiTask) => BASE_IMAGE_BY_AI_TASK[aiTask] ?? BASE_IMAGE_BY_ENGINE[aiTask.split("-")[0] as string])
			.filter(Boolean),
	)
	return BaseDockerServices.filter((service) => needed.has(service))
}
