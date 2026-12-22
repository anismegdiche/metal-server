export type TAiImageVariant = "slim" | "full"

export function ResolveAiImageVariant(raw: string | undefined = process.env.VARIANT): TAiImageVariant {
	const variant = (raw ?? "slim").trim().toLowerCase()
	if (variant !== "slim" && variant !== "full") {
		throw new Error(`Invalid VARIANT '${raw}'. Expected 'slim' or 'full'.`)
	}
	return variant
}

export function AiImageNameForVariant(imageName: string, variant: TAiImageVariant): string {
	const match = /^(.*):([^:]+)$/.exec(imageName)
	if (!match) return `${imageName}-${variant}`
	const [, repository, tag] = match
	return `${repository}:${tag}-${variant}`
}

export function AiModelVolumeForVariant(
	dockerVolume: string[] | undefined,
	variant: TAiImageVariant,
): string[] | undefined {
	if (variant === "full") return undefined
	return dockerVolume?.length ? dockerVolume : undefined
}

export function BindMountHostPath(binding: string): string | undefined {
	const windowsPath = /^([A-Za-z]:[\\/][^:]*):/.exec(binding)
	if (windowsPath?.[1]) return windowsPath[1]
	const separator = binding.indexOf(":")
	return separator < 0 ? undefined : binding.slice(0, separator)
}

export function IsBindMount(binding: string): boolean {
	const hostPath = BindMountHostPath(binding) ?? ""
	return hostPath.startsWith("/") || hostPath.startsWith(".") || /^[A-Za-z]:[\\/]/.test(hostPath)
}
