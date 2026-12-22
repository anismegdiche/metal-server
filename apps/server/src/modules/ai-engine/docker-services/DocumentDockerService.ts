//
//
//

import { AiEngine } from "../AiEngine"
import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

// FROM model-docling
export const DocumentParsingDockerService: TAiDockerService = {
	Name: "document-parsing",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-document-parsing:1.0.0`,
	ImageContext: AiEngineImageContext(["document/parsing", "worker_common.py"]),
	Dockerfile: "document/parsing/Dockerfile",
	InternalUrl: "/document-parsing",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const DocumentTableExtractionDockerService: TAiDockerService = {
	Name: "document-table-extraction",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-document-table-extraction:1.0.0`,
	ImageContext: AiEngineImageContext(["document/table-extraction", "worker_common.py"]),
	Dockerfile: "document/table-extraction/Dockerfile",
	InternalUrl: "/document-table-extraction",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const DocumentDockerServices: TAiDockerService[] = [
	DocumentParsingDockerService,
	DocumentTableExtractionDockerService,
]
