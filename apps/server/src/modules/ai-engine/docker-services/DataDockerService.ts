//
//
//

import { AiEngine } from "../AiEngine"
import { DOCKER } from "../consts/DOCKER"
import type { TAiDockerService } from "../types/TAiDockerService"
import { AiEngineImageContext } from "./AiEngineImageContext"

export const DataAnomalyDetectionDockerService: TAiDockerService = {
	Name: "data-anomaly-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-data-anomaly-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["data/anomaly-detection", "worker_common.py"]),
	Dockerfile: "data/anomaly-detection/Dockerfile",
	InternalUrl: "/data-anomaly-detection",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const DataForecastingDockerService: TAiDockerService = {
	Name: "data-forecasting",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-data-forecasting:1.0.0`,
	ImageContext: AiEngineImageContext(["data/forecasting", "worker_common.py"]),
	Dockerfile: "data/forecasting/Dockerfile",
	InternalUrl: "/data-forecasting",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const DataColumnTypeDetectionDockerService: TAiDockerService = {
	Name: "data-column-type-detection",
	Port: 5000,
	ImageName: `${DOCKER.AI_ENGINE_PREFIX}-data-column-type-detection:1.0.0`,
	ImageContext: AiEngineImageContext(["data/column-type-detection", "model/gliner/gliner_common.py", "worker_common.py"]),
	Dockerfile: "data/column-type-detection/Dockerfile",
	InternalUrl: "/data-column-type-detection",
	SupportsModelVariants: true,
	get DockerVolume() {
		return [`${AiEngine.modelsPath}:/data/models`]
	},

}

export const DataDockerServices: TAiDockerService[] = [
	DataAnomalyDetectionDockerService,
	DataForecastingDockerService,
	DataColumnTypeDetectionDockerService,
]
