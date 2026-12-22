//
//
//

//
import type { TJson } from "@metal/types"
import type { ImageBuildContext } from "dockerode"
import type { Mutex } from "../../../utils/Mutex"

//
export type TAiDockerService = {
	Name: string
	InstanceName?: string
	Port?: number
	ImageName: string
	ImageContext?: ImageBuildContext
	/** Dockerfile path relative to the build context root (defaults to `Dockerfile`) */
	Dockerfile?: string
	DockerVolume?: string[]
	/** Extra Docker build args (VARIANT is added automatically for variant-capable services) */
	BuildArgs?: Record<string, string>
	/** True when this service image supports slim/full targets and model volume mounting */
	SupportsModelVariants?: boolean
	Options?: TJson
	InternalUrl?: string
	Lock?: Mutex
	PipeLoaded?: boolean
	IdleSince?: number
}
