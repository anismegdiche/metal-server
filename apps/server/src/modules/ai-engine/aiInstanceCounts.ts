//
import { AiDocker } from "./AiDocker"
import type { TAiDockerService } from "./types/TAiDockerService"

/** Count active containers for a service instance (best-effort). */
export async function getActiveInstanceCount(instanceName: string): Promise<number> {
	try {
		const service = {
			Name: instanceName,
			InstanceName: instanceName,
			ImageName: instanceName,
		} as TAiDockerService
		const active = await AiDocker.ListActiveContainers(service)
		return Math.max(active.length, 1)
	} catch {
		return 1
	}
}
