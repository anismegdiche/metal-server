//
//
//

import { Logger } from "@metal/logger"
import type { TJson } from "@metal/types"
import { StringUtils } from "@metal/utils"
import axios, { type AxiosResponse } from "axios"
//
import { clsClonable } from "../../../utils/base/clsClonable"
import { SynchronizerManager } from "../../../utils/SynchronizerManager"
import { Utils } from "../../../utils/Utils"
import { ConfigManager } from "../../core/ConfigManager"
import type { U__server_ai_engines } from "../../core/types/U__server"
import type { AI_ENGINE } from "../@consts"
import type { TAiArguments, TAiOutput } from "../@types"
import { AiDocker } from "../AiDocker"
import { postWithRetry } from "../aiHttpRetry"
import { getAiPerfConfig } from "../aiPerfConfig"
import type { T__ai_engines_ai_engine } from "../types/T__ai_engines_ai_engine"
import type { TAiDockerService } from "../types/TAiDockerService"
import type { IAiEngine } from "./IAiEngine"

//
const IMAGE_DEFAULT_HEADERS = {
	headers: {
		"Content-Type": "application/json",
	},
}

//
export abstract class absAiEngine extends clsClonable implements IAiEngine {
	abstract AiEngineName: AI_ENGINE
	InstanceName!: string
	InstanceApiUrl!: string
	InstanceConfig!: T__ai_engines_ai_engine
	InstanceCommonConfig!: U__server_ai_engines
	abstract AiDockerService: Record<string, TAiDockerService>
	abstract RunTask: Record<string, (args: TAiArguments) => Promise<TAiOutput>>

	private static readonly ReadyUntil = new Map<string, number>()
	private static readonly ReadyChecks = new Map<string, Promise<void>>()

	protected getRetryTimeouts() {
		const cfg = getAiPerfConfig()
		return {
			maxAttempts: cfg["retry-max-attempts"],
			baseMs: cfg["retry-base-ms"],
			maxMs: cfg["retry-max-ms"],
			requestTimeoutMs: cfg["request-timeout"],
		}
	}

	/**
	 * Readiness is established once per engine instance and shared by all rows of a step.
	 * A failed check is not cached, so the next step can wait for a replacement container.
	 */
	protected async WaitHealthy(): Promise<void> {
		const key = `${this.AiEngineName}:${this.InstanceName}`
		if ((absAiEngine.ReadyUntil.get(key) ?? 0) > Date.now()) return

		let check = absAiEngine.ReadyChecks.get(key)
		if (!check) {
			const sleep = AiDocker.Config?.sleep ?? 5_000
			const timeout = AiDocker.Config?.timeout ?? Math.min(getAiPerfConfig()["request-timeout"], 60_000)
			check = (async () => {
				const healthy = await Utils.Wait(async () => await this.IsHealthy(), sleep, timeout)
				if (!healthy) {
					absAiEngine.ReadyUntil.delete(key)
					throw new Error(`${this.InstanceName}: engine not healthy after wait`)
				}
				absAiEngine.ReadyUntil.set(key, Date.now() + Math.min(timeout, 30_000))
			})().finally(() => {
				absAiEngine.ReadyChecks.delete(key)
			})
			absAiEngine.ReadyChecks.set(key, check)
		}
		await check
	}

	async _postData(data: string | string[] | TJson, params?: TJson): Promise<AxiosResponse> {
		const _url = StringUtils.Url(this.InstanceApiUrl, "run")
		const to = this.getRetryTimeouts()
		return postWithRetry(
			() =>
				axios.post(
					_url,
					{
						input_data: data,
						params,
					},
					{ ...IMAGE_DEFAULT_HEADERS, timeout: to.requestTimeoutMs },
				),
			to,
			this.InstanceName,
		)
	}

	async Init(aiName: string, aiConfig: T__ai_engines_ai_engine): Promise<void> {
		this.InstanceName = aiName
		this.InstanceConfig = aiConfig
		this.InstanceCommonConfig = ConfigManager.Get<U__server_ai_engines>("server.ai-engines")
		this.InstanceApiUrl = StringUtils.Url(aiConfig.url || this.InstanceCommonConfig["engines-url"], this.InstanceName)
	}

	abstract Run(params: TAiArguments): Promise<TAiOutput>

	async RunBatch(argsList: TAiArguments[]): Promise<TAiOutput[]> {
		const out: TAiOutput[] = []
		for (const a of argsList) {
			out.push(await this.Run(a))
		}
		return out
	}

	abstract Prepare(): Promise<void>

	@SynchronizerManager.Synchronized()
	async IsHealthy(): Promise<boolean> {
		const _url = StringUtils.Url(this.InstanceApiUrl, "health")
		const to = this.getRetryTimeouts()

		const _isHealthy = await axios
			.get(_url, { timeout: Math.min(to.requestTimeoutMs, 30000) })
			.then((response) => response.status === 200)
			.catch(() => false)

		Logger.Info(
			`${Logger.Out} '${this.InstanceName}': ${_isHealthy ? "🟢" : "🔴"} Health check at ${_url}, ${_isHealthy ? "Ok" : "Ko"}`,
		)

		return _isHealthy
	}
}
