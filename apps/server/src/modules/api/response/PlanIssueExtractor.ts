import type { ZodIssue } from "zod"

export type TPlanIssue = {
	stepIndex: number
	stepKey: string
	field: string
	message: string
}

const STEPS_KEY = "steps"

/** A leaf issue with its reconstructed absolute path and the top-level union candidate it came from. */
type TLeaf = { path: string[]; message: string; candidate?: number }

/**
 * Flatten an issue tree into leaf issues. Zod v4 unions (`invalid_union`) carry
 * candidate branches in `.errors`; every candidate's paths are relative to its
 * own union, so we walk down, accumulating paths, to recover the absolute
 * location of each leaf (e.g. `plans.x.steps.1.select.fields`).
 */
function expandLeaves(issue: ZodIssue, prefix: string[] = [], candidate?: number): TLeaf[] {
	const full = [...prefix, ...issue.path.map(String)]
	const errors = (issue as { errors?: ZodIssue[][] | undefined }).errors
	if (errors) {
		return errors.flatMap((branch, branchIndex) =>
			branch.flatMap((sub) => expandLeaves(sub, full, candidate ?? branchIndex)),
		)
	}
	const nested = (issue as { issues?: ZodIssue[] | undefined }).issues
	if (nested) return nested.flatMap((sub) => expandLeaves(sub, full, candidate))
	return [{ path: full, message: issue.message, candidate }]
}

/** A message is boilerplate when it's zod's generic union answer, not an actionable reason. */
function isBoilerplate(message: string): boolean {
	return (
		message === "Invalid input" ||
		message === "Required" ||
		message.startsWith("Invalid input: expected") ||
		message.includes("received undefined")
	)
}

/**
 * Pick the leaves that best explain a failure:
 * - group leaves by the union candidate (step type) they came from
 * - prefer the candidate that reports the most actionable reasons, else the one
 *   whose params got validated the deepest (that candidate is the step kind used)
 * - within that candidate, prefer informative messages and drop whole-object noise
 */
function chooseExplanatory(leaves: TLeaf[]): TLeaf[] {
	const groups = new Map<number | "solo", TLeaf[]>()
	for (const leaf of leaves) {
		const key = leaf.candidate ?? "solo"
		const group = groups.get(key)
		if (group) group.push(leaf)
		else groups.set(key, [leaf])
	}

	let best: { key: number | "solo"; informative: number; depth: number } | undefined
	for (const [key, group] of groups) {
		const informative = group.filter((leaf) => !isBoilerplate(leaf.message)).length
		const depth = group.reduce((max, leaf) => Math.max(max, leaf.path.length), 0)
		if (!best || informative > best.informative || (informative === best.informative && depth > best.depth)) {
			best = { key, informative, depth }
		}
	}
	if (!best) return leaves

	const chosen = groups.get(best.key) ?? []
	const withField = chosen.filter((leaf) => leaf.path.length > 0)
	const candidates = withField.length > 0 ? withField : chosen
	const informative = candidates.filter((leaf) => !isBoilerplate(leaf.message))
	return (informative.length > 0 ? informative : candidates).filter(byUniquePathMessage)
}

/** De-duplicate leaves that describe the same field with the same reason. */
function byUniquePathMessage(leaf: TLeaf, index: number, all: TLeaf[]): boolean {
	return (
		all.findIndex((other) => other.path.join(".") === leaf.path.join(".") && other.message === leaf.message) === index
	)
}

/**
 * Turn Zod issues from a plan-config validation into structured, per-step issues.
 * Each plan step is a union (`{ [stepKey]: params }`); zod v4 collapses a failure
 * to `invalid_union` pointing at the whole step with the message "Invalid input".
 * This flattens the nested union candidates and filters for the most explanatory
 * leaf, so the studio can highlight the exact field with an actionable reason.
 */
export function ParsePlanIssues(issues: ZodIssue[]): TPlanIssue[] {
	const planIssues: TPlanIssue[] = []
	for (const issue of issues) {
		const leaves = expandLeaves(issue)
		const relevant = leaves.filter((leaf) => leaf.path.includes(STEPS_KEY))
		if (relevant.length === 0) continue
		for (const selected of chooseExplanatory(relevant)) {
			const path = selected.path
			const stepsIndex = path.indexOf(STEPS_KEY)
			const stepIndex = Number(path[stepsIndex + 1])
			if (!Number.isInteger(stepIndex) || stepIndex < 0) continue
			planIssues.push({
				stepIndex,
				stepKey: path[stepsIndex + 2] ?? "",
				field: path.slice(stepsIndex + 3).join("."),
				message: selected.message.replace(/^Invalid input: /, ""),
			})
		}
	}
	return dedupe(planIssues.filter((issue) => issue.stepKey !== "" || issue.field !== ""))
}

/** Name of the failing plan, derived from issue paths like `plans.<name>.steps...`. */
export function PlanName(issues: ZodIssue[]): string {
	const planPath = issues.find((issue) => issue.path[0] === "plans")?.path
	return planPath && planPath.length > 1 ? String(planPath[1]) : ""
}

/** Build a user-friendly, step-aware validation message for a plan-config failure. */
export function PlanValidationMessage(issues: ZodIssue[]): string {
	const planName = PlanName(issues)
	const prefix = planName ? `Plan '${planName}' could not be saved` : "Plan could not be saved"
	const stepIssues = ParsePlanIssues(issues)
	if (stepIssues.length === 0) {
		return `${prefix}: ${issues.map((issue) => issue.message).join("; ")}`
	}
	const parts = stepIssues.map((issue) => {
		const label = `step ${issue.stepIndex + 1}${issue.stepKey ? ` (${issue.stepKey})` : ""}`
		return issue.field ? `${label}: '${issue.field}' ${issue.message}` : `${label}: ${issue.message}`
	})
	return `${prefix}: ${parts.join("; ")}`
}

/** Drop exact duplicate issues (same step/field/message). */
function dedupe(issues: TPlanIssue[]): TPlanIssue[] {
	const seen = new Set<string>()
	const result: TPlanIssue[] = []
	for (const issue of issues) {
		const key = `${issue.stepIndex}|${issue.stepKey}|${issue.field}|${issue.message}`
		if (seen.has(key)) continue
		seen.add(key)
		result.push(issue)
	}
	return result
}
