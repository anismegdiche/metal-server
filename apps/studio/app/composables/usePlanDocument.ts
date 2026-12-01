import type { Edge, Node } from "@vue-flow/core"
import { MarkerType } from "@vue-flow/core"
import type { UnwrapRef } from "vue"
import type { TAuxNodeData, TPlanItem, TPlanNodeData, TPlanStepIssue, TPlanSummary, TSchemaInfo, TStep, TStepEntry, TStepParams } from "~/types/plans"
import { aiTaskToStepKey, getStepMeta } from "~/utils/plans/stepRegistry"

export const PLAN_DOCUMENT_KEY = Symbol("plan-document")

export const NODE_PRIMARY_W = 260
export const NODE_PRIMARY_H = 160
export const NODE_AUXILIARY_H = 160
export const NODE_AUXILIARY_W = 100

export const GAP = 24
export const START_X = 340
export const START_Y = 40

/** Steps that get an auxiliary schema/entity context node, and on which side(s) */
export const AUX_SIDE: Record<string, "left" | "right" | "both"> = {
	select: "left",
	join: "left",
	sync: "both",
	insert: "right",
	update: "right",
	delete: "right",
}

/** Horizontal offset (px) separating an auxiliary node from its primary node */
export const AUX_OFFSET = 40

const API_PREFIX = "/server-api/api/config"

export type PlanDocument = UnwrapRef<ReturnType<typeof usePlanDocument>>

/** Extract a readable message from $fetch/server errors */
function errorMessage(err: unknown): string {
	const candidate = err as { data?: { error?: unknown; message?: unknown }; message?: unknown } | undefined
	const message = candidate?.data?.error ?? candidate?.data?.message ?? candidate?.message
	return typeof message === "string" ? message : String(err)
}

/** Parse a failed-save payload's `details.issues` into per-step issues keyed by entry id */
function mapStepIssues(err: unknown, entries: TStepEntry[]): Record<string, TPlanStepIssue[]> {
	const details = (err as { data?: { details?: { issues?: unknown } } })?.data?.details
	if (!details?.issues || !Array.isArray(details.issues)) return {}
	const mapped: Record<string, TPlanStepIssue[]> = {}
	for (const raw of details.issues) {
		const issue = raw as TPlanStepIssue
		if (typeof issue?.stepIndex !== "number" || issue.stepIndex < 0) continue
		const entry = entries[issue.stepIndex]
		if (!entry) continue
		if (!mapped[entry.id]) mapped[entry.id] = []
		mapped[entry.id]!.push(issue)
	}
	return mapped
}

/** Deep-plain clone. `structuredClone` throws on Vue reactive proxies, and params are JSON-only data. */
export function clonePlain<T>(value: T): T {
	if (value === null || typeof value !== "object") return value
	return JSON.parse(JSON.stringify(value)) as T
}

export function usePlanDocument() {
	const plans = ref<TPlanSummary[]>([])
	const schemas = ref<TSchemaInfo[]>([])
	const currentPlanName = ref("")
	const planMeta = ref<{ "on-error"?: Record<string, unknown>; "failure-strategy"?: string }>({})
	const entries = ref<TStepEntry[]>([])
	const flowNodes = shallowRef<Node<TPlanNodeData | TAuxNodeData>[]>([])
	const flowEdges = shallowRef<Edge[]>([])
	const selectedNodeId = ref<string | null>(null)
	const dirty = ref(false)
	const loading = ref(false)
	const saving = ref(false)
	const saveStatus = ref<"idle" | "saving" | "saved" | "error">("idle")
	const error = ref<string | null>(null)
	/** Validation issues per step id (from a failed save), used to highlight steps/fields */
	const stepIssues = ref<Record<string, TPlanStepIssue[]>>({})

	let nodeSeq = 0

	const stepCount = computed(() => entries.value.length)
	const selectedEntry = computed(() => entries.value.find((entry) => entry.id === selectedNodeId.value))

	/** Build Vue Flow nodes/edges from the ordered step entries (vertical top→bottom) */
	function buildGraph() {
		const nodes: Node<TPlanNodeData | TAuxNodeData>[] = entries.value.map((entry, index) => {
			const meta = getStepMeta(entry.stepKey)
			return {
				id: entry.id,
				type: "step",
				position: { x: START_X, y: START_Y + index * (NODE_PRIMARY_H + GAP) },
				width: NODE_PRIMARY_W,
				data: {
					stepKey: entry.stepKey,
					stepName: meta.label ?? entry.stepKey,
					category: meta.category,
					color: meta.color,
					icon: meta.icon,
					params: entry.params,
					hasError: (stepIssues.value[entry.id]?.length ?? 0) > 0,
				},
			}
		})

		const edges: Edge[] = []
		for (let index = 0; index < entries.value.length - 1; index++) {
			edges.push({
				id: `edge-${index}`,
				source: entries.value[index]!.id,
				target: entries.value[index + 1]!.id,
				type: "smoothstep",
				markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
			})
		}

		// Auxiliary schema/entity context nodes for read/write data steps.
		// They are fully derived from the step params, so removing the primary
		// node automatically removes its auxiliary node on the next rebuild.
		entries.value.forEach((entry) => {
			const params = entry.params
			if (!params || typeof params !== "object") return

			const side = AUX_SIDE[entry.stepKey]
			if (side === undefined) return
			const stepConfig = getStepMeta(entry.stepKey)
			const index = entries.value.findIndex((e) => e.id === entry.id)
			const baseY = START_Y + index * (NODE_PRIMARY_H + GAP)

			// For "both" (sync), the left node shows the source (from.*) context
			// and the right node shows the destination (to.*) context.
			const record = params as Record<string, unknown>
			const from = (record.from && typeof record.from === "object" ? record.from : {}) as Record<string, unknown>
			const to = (record.to && typeof record.to === "object" ? record.to : {}) as Record<string, unknown>
			const specs:
				| { side: "left" | "right"; schema: string | undefined; entity: string | undefined }[]
				| undefined =
				side === "both"
					? [
							{
								side: "left",
								schema: typeof from.schema === "string" ? from.schema : undefined,
								entity: typeof from.entity === "string" ? from.entity : undefined,
							},
							{
								side: "right",
								schema: typeof to.schema === "string" ? to.schema : undefined,
								entity: typeof to.entity === "string" ? to.entity : undefined,
							},
						]
					: [
							{
								side,
								schema: typeof params.schema === "string" ? params.schema : undefined,
								entity: typeof params.entity === "string" ? params.entity : undefined,
							},
						]

			specs.forEach((spec) => {
				if (!spec.schema && !spec.entity) return

				const x = spec.side === "left"
					? START_X - AUX_OFFSET - 60 - NODE_AUXILIARY_W
					: START_X + NODE_PRIMARY_W + AUX_OFFSET
				const auxId = `${entry.id}-${spec.side}-ctx`

				nodes.push({
					id: auxId,
					type: "aux",
					position: { x, y: baseY },
					width: NODE_PRIMARY_W,
					height: NODE_PRIMARY_H,
					draggable: false,
					connectable: false,
					selectable: false,
					focusable: false,
					data: {
						stepKey: entry.stepKey,
						side: spec.side,
						color: stepConfig.color,
						schema: spec.schema,
						entity: spec.entity,
					},
				} satisfies Node<TAuxNodeData>)

				// Side-to-side connector (arrow points from primary step into its data node)
				edges.push({
					id: `edge-${auxId}`,
					source: entry.id,
					target: auxId,
					sourceHandle: spec.side === "left" ? "left" : "right",
					targetHandle: spec.side === "left" ? "right" : "left",
					type: "straight",
					markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
				})
			})
		})

		flowNodes.value = nodes
		flowEdges.value = edges
	}

	function parseStep(step: TStep): { stepKey: string; params: TStepParams } {
		const [stepKey, rawParams] = Object.entries(step)[0] ?? ["select", {}]
		if (rawParams === null || rawParams === undefined) return { stepKey, params: "" }
		if (typeof rawParams === "string") return { stepKey, params: rawParams }
		const params = { ...rawParams }
		if (stepKey === 'run') {
			// Resolve `run` steps to their AI-task preset (display key) when known
			const presetKey = aiTaskToStepKey(params.ai, params.task)
			if (presetKey) return { stepKey: presetKey, params }
		}
		return { stepKey, params }
	}

	function resetPlan() {
		entries.value = []
		planMeta.value = {}
		selectedNodeId.value = null
		dirty.value = false
		error.value = null
		saveStatus.value = "idle"
		stepIssues.value = {}
		buildGraph()
	}

	/** Load the plan list from the config API */
	async function loadPlans() {
		try {
			const section = await $fetch<Record<string, TPlanItem>>(`${API_PREFIX}/plans`)
			plans.value = Object.entries(section ?? {}).map(([name, item]) => ({
				name,
				stepsCount: Array.isArray(item?.steps) ? item.steps.length : 0,
			}))
		} catch (err) {
			plans.value = []
			error.value = `Failed to load plans: ${errorMessage(err)}`
		}
	}

	/** Load schema/entity metadata for pickers. The config section only holds source
	 * definitions, so entities are resolved per schema via `GET /schema/:name`. */
	async function listSchemaEntities(name: string): Promise<string[]> {
		try {
			const response = await $fetch<{ rows?: Record<string, unknown>[] }>(`/server-api/schema/${encodeURIComponent(name)}`)
			return (response?.rows ?? [])
				.map((row) => row?.name as string | undefined)
				.filter((entity): entity is string => typeof entity === "string")
		} catch {
			return []
		}
	}

	async function loadSchemas() {
		try {
			const section = await $fetch<Record<string, unknown>>(`${API_PREFIX}/schemas`)
			const names = Object.keys(section ?? {})
			const withEntities = await Promise.all(
				names.map(async (name) => ({
					name,
					entities: await listSchemaEntities(name),
				})),
			)
			schemas.value = withEntities
		} catch {
			schemas.value = []
		}
	}

	/** Load a single plan into the editor */
	async function loadPlan(name: string) {
		loading.value = true
		error.value = null
		try {
			const item = await $fetch<TPlanItem>(`${API_PREFIX}/plans/${encodeURIComponent(name)}`)
			const steps = Array.isArray(item?.steps) ? item.steps : []
			entries.value = steps.map((step) => {
				const { stepKey, params } = parseStep(step)
				nodeSeq += 1
				return { id: `step-${nodeSeq}`, stepKey, params }
			})
			planMeta.value = {
				"on-error": item?.["on-error"],
				"failure-strategy": item?.["failure-strategy"],
			}
			currentPlanName.value = name
			selectedNodeId.value = null
			dirty.value = false
			saveStatus.value = "idle"
			stepIssues.value = {}
			buildGraph()
		} catch (err) {
			error.value = `Failed to load plan: ${errorMessage(err)}`
		} finally {
			loading.value = false
		}
	}

	/** Prepare an empty local plan (persisted on next save) */
	function createPlan(name: string) {
		nodeSeq = 0
		currentPlanName.value = name
		planMeta.value = {}
		entries.value = []
		selectedNodeId.value = null
		dirty.value = true
		error.value = null
		saveStatus.value = "idle"
		stepIssues.value = {}
		buildGraph()
	}

	/** Delete a plan from the config API */
	async function deletePlan(name: string) {
		try {
			await $fetch(`${API_PREFIX}/plans/${encodeURIComponent(name)}`, { method: "DELETE" })
			if (currentPlanName.value === name) {
				currentPlanName.value = ""
				resetPlan()
			}
			await loadPlans()
		} catch (err) {
			error.value = `Failed to delete plan: ${errorMessage(err)}`
		}
	}

	/** Persist the current plan and reload the server config */
	async function save() {
		if (!currentPlanName.value) return
		saving.value = true
		error.value = null
		saveStatus.value = "saving"
		stepIssues.value = {}
		const body: TPlanItem = {
			steps: entries.value.map((entry) => {
				const meta = getStepMeta(entry.stepKey)
				const params = typeof entry.params === "string" && entry.params === "" ? null : entry.params
				// AI-task presets serialize under the `run` step key (server schema)
				if (meta.ai && meta.task) {
					const runParams = typeof entry.params === 'object' ? entry.params : {}
					return { run: { ai: meta.ai, task: meta.task, ...runParams } } as TStep
				}
				return { [entry.stepKey]: params }
			}),
		}
		if (planMeta.value["on-error"] !== undefined) body["on-error"] = planMeta.value["on-error"]
		if (planMeta.value["failure-strategy"] !== undefined) body["failure-strategy"] = planMeta.value["failure-strategy"]
		try {
			await $fetch(`${API_PREFIX}/plans/${encodeURIComponent(currentPlanName.value)}`, { method: "PUT", body })
			await $fetch(`${API_PREFIX}/reload`, { method: "POST" })
			dirty.value = false
			saveStatus.value = "saved"
			await loadPlans()
		} catch (err) {
			saveStatus.value = "error"
			error.value = `Failed to save plan: ${errorMessage(err)}`
			stepIssues.value = mapStepIssues(err, entries.value)
			buildGraph()
		} finally {
			saving.value = false
		}
	}

	/** Insert a step. index undefined = append at the end */
	function addStep(stepKey: string, index?: number) {
		nodeSeq += 1
		const meta = getStepMeta(stepKey)
		const entry: TStepEntry = {
			id: `step-${nodeSeq}`,
			stepKey,
			params: clonePlain(meta.defaultParams),
		}
		if (index === undefined || index >= entries.value.length) entries.value.push(entry)
		else entries.value.splice(index, 0, entry)
		selectedNodeId.value = entry.id
		dirty.value = true
		stepIssues.value = {}
		buildGraph()
		return entry.id
	}

	function removeStep(id: string) {
		const index = entries.value.findIndex((entry) => entry.id === id)
		if (index === -1) return
		entries.value.splice(index, 1)
		if (selectedNodeId.value === id) selectedNodeId.value = null
		dirty.value = true
		stepIssues.value = {}
		buildGraph()
	}

	/** Move a step by a relative delta (-1 / +1) */
	function moveStep(id: string, delta: number) {
		const index = entries.value.findIndex((entry) => entry.id === id)
		const target = index + delta
		if (index === -1 || target < 0 || target >= entries.value.length) return
		const [entry] = entries.value.splice(index, 1)
		entries.value.splice(target, 0, entry!)
		dirty.value = true
		stepIssues.value = {}
		buildGraph()
	}

	/** Snap a dragged node to the nearest slot (by y) and re-sort */
	function snapNode(id: string, y: number) {
		const index = entries.value.findIndex((entry) => entry.id === id)
		if (index === -1) return
		const slot = Math.min(Math.max(Math.round((y - START_Y) / (NODE_PRIMARY_H + GAP)), 0), entries.value.length - 1)
		if (slot === index) {
			buildGraph()
			return
		}
		const [entry] = entries.value.splice(index, 1)
		entries.value.splice(slot, 0, entry!)
		dirty.value = true
		stepIssues.value = {}
		buildGraph()
	}

	function updateParams(id: string, params: TStepParams) {
		const entry = entries.value.find((e) => e.id === id)
		if (!entry) return
		entry.params = params
		if (stepIssues.value[id] !== undefined) {
			const next = { ...stepIssues.value }
			delete next[id]
			stepIssues.value = next
		}
		dirty.value = true
		buildGraph()
	}

	function setSelected(id: string | null) {
		selectedNodeId.value = id
	}

	function setPlanMeta(meta: { "on-error"?: Record<string, unknown>; "failure-strategy"?: string }) {
		planMeta.value = meta
		dirty.value = true
	}

	function clearError() {
		error.value = null
	}

	return {
		plans,
		schemas,
		currentPlanName,
		planMeta,
		entries,
		flowNodes,
		flowEdges,
		selectedNodeId,
		selectedEntry,
		stepCount,
		dirty,
		loading,
		saving,
		saveStatus,
		error,
		stepIssues,
		loadPlans,
		loadSchemas,
		loadPlan,
		createPlan,
		deletePlan,
		save,
		addStep,
		removeStep,
		moveStep,
		snapNode,
		updateParams,
		setSelected,
		setPlanMeta,
		resetPlan,
		clearError,
	}
}

/** Child components inject the document instance created by PlanDesigner */
export function usePlanDocumentInjected(): PlanDocument {
	const doc = inject<PlanDocument>(PLAN_DOCUMENT_KEY)
	if (!doc) throw new Error("usePlanDocumentInjected must be used within <PlanDesigner>")
	return doc
}
