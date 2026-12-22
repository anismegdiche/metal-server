//
//
//

import type { ImageBuildContext } from "dockerode"
//
import { ServerCore } from "../../core/ServerCore"

/**
 * Builds the Docker image build context of an AI engine service.
 *
 * `context` is exposed as a lazy getter on purpose: the docker service definitions
 * are evaluated while `ServerCore` is still initializing
 * (`ServerCore` → `ServerInitializer` → `AiEngine` → `docker-services/*`).
 * Reading `ServerCore.GetWorkspacePath()` at module load time would hit the
 * temporal dead zone and throw `ReferenceError: Cannot access 'ServerCore' before initialization`.
 *
 * The context root is the shared `.docker/ai-engines/services` directory so that
 * every service can reuse the top-level `worker_common.py`. Services whose
 * Dockerfile is not named `Dockerfile` at the context root must set the
 * `Dockerfile` field on their `TAiDockerService` definition.
 *
 * @param src Files/directories to include in the build context, relative to `.docker/ai-engines/services`
 */
export function AiEngineImageContext(src: string[]): ImageBuildContext {
	return {
		get context(): string {
			return `${ServerCore.GetWorkspacePath()}/.docker/ai-engines/services`
		},
		// Shared slim/full bootstrap helpers used by service Dockerfiles.
		src: [...new Set([...src, "model_bootstrap.sh", "download_hf_model.py"])],
	}
}
