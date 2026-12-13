//
//
//
import { Logger } from "@metal/logger"
import { AiDocker } from "./AiDocker"
import type { IAiEngine } from "./base/IAiEngine"
import {
	BaseAudioDockerService,
	BaseImageDockerService,
	BaseTextDockerService,
} from "./docker-services/BaseDockerService"
import {
	DoclingDockerService,
	GliClassDockerService,
	GlinerDockerService,
	SentenceTransformersDockerService,
	WhisperDockerService,
} from "./docker-services/ModelDockerService"
import { Audio } from "./engine/Audio"
import { Data } from "./engine/Data"
import { Document } from "./engine/Document"
import { Image } from "./engine/Image"
import { Ocr } from "./engine/Ocr"
import { Text } from "./engine/Text"
import type { TAiDockerService } from "./types/TAiDockerService"

//
export class AiBuilder {
	/**
	 * Builds every image: each chain builds its base image, then the model images that build FROM it,
	 * then the services of the engines using them.
	 */
	static async PrepareImages() {
		await Promise.all([
			AiBuilder.PrepareChain(
				BaseTextDockerService,
				[GliClassDockerService, SentenceTransformersDockerService, GlinerDockerService],
				[new Text(), new Data()],
			),
			// ocr-handwriting-to-string builds FROM base-image (ocr-image-to-string is standalone)
			AiBuilder.PrepareChain(BaseImageDockerService, [DoclingDockerService], [new Image(), new Document(), new Ocr()]),
			AiBuilder.PrepareChain(BaseAudioDockerService, [WhisperDockerService], [new Audio()]),
		])
	}

	static async PrepareChain(base: TAiDockerService, models: TAiDockerService[], engines: IAiEngine[]) {
		await AiDocker.BuildServiceImage(base)
		for (const model of models) await AiDocker.BuildServiceImage(model).catch(Logger.Error)
		await Promise.all(engines.map((engine) => AiBuilder.PrepareAiEngines(engine)))
	}

	static async PrepareAiEngines(_ai: IAiEngine) {
		await _ai.Prepare().then(() => {
			return Promise.all(
				Object.values(_ai.AiDockerService).map((service) => AiDocker.BuildServiceImage(service).catch(Logger.Error)),
			)
		})
	}
}
