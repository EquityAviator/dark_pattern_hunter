/**
 * Aggregating run scores into the thesis tables (Phase 5).
 *
 * Precision / recall / F1 per category and system, micro and macro averages
 * with bootstrap 95% confidence intervals (resampling whole runs, seeded so a
 * report is reproducible), box accuracy, status calibration, navigator
 * susceptibility, and cost / speed per model.
 */
import { type CategoryCounts, type Counts, type RunScore, SYSTEMS, SYSTEM_LABEL, type SystemId } from './score'

export interface PRF {
	precision: number
	recall: number
	f1: number
	tp: number
	fp: number
	fn: number
}

export function prf(c: Counts): PRF {
	const precision = c.tp + c.fp ? c.tp / (c.tp + c.fp) : 0
	const recall = c.tp + c.fn ? c.tp / (c.tp + c.fn) : 0
	const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
	return { precision, recall, f1, ...c }
}

function addCounts(into: CategoryCounts, from: CategoryCounts) {
	for (const [cat, c] of Object.entries(from)) {
		const t = (into[cat] ??= { tp: 0, fp: 0, fn: 0 })
		t.tp += c.tp
		t.fp += c.fp
		t.fn += c.fn
	}
}

function micro(cc: CategoryCounts): PRF {
	const total = { tp: 0, fp: 0, fn: 0 }
	for (const c of Object.values(cc)) {
		total.tp += c.tp
		total.fp += c.fp
		total.fn += c.fn
	}
	return prf(total)
}

/** Mean F1 over categories that have truth (a category only ever predicted counts as F1 0). */
function macroF1(cc: CategoryCounts): number {
	const cats = Object.values(cc).filter((c) => c.tp + c.fn + c.fp > 0)
	return cats.length ? cats.reduce((n, c) => n + prf(c).f1, 0) / cats.length : 0
}

/** Small seeded PRNG (mulberry32), so bootstrap intervals are reproducible. */
function rng(seed: number) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export interface Interval {
	low: number
	high: number
}

function bootstrap(runs: readonly RunScore[], stat: (sample: readonly RunScore[]) => number, iterations = 1000, seed = 7): Interval {
	if (runs.length < 2) {
		const v = stat(runs)
		return { low: v, high: v }
	}
	const rand = rng(seed)
	const values: number[] = []
	for (let i = 0; i < iterations; i++) {
		const sample = Array.from({ length: runs.length }, () => runs[Math.floor(rand() * runs.length)])
		const v = stat(sample)
		// A resample with no truth and no predictions (e.g. only honest-shop runs) has no F1.
		if (!Number.isNaN(v)) values.push(v)
	}
	if (!values.length) return { low: Number.NaN, high: Number.NaN }
	values.sort((a, b) => a - b)
	const n = values.length
	return { low: values[Math.floor(n * 0.025)], high: values[Math.min(n - 1, Math.floor(n * 0.975))] }
}

export type Scope = 'reached' | 'endToEnd'

/** NaN when the counts hold nothing at all (no truth, no prediction). */
function definedOr(cc: CategoryCounts, f: (cc: CategoryCounts) => number): number {
	const any = Object.values(cc).some((c) => c.tp + c.fp + c.fn > 0)
	return any ? f(cc) : Number.NaN
}

function systemCounts(runs: readonly RunScore[], system: SystemId, scope: Scope): CategoryCounts {
	const cc: CategoryCounts = {}
	for (const r of runs) addCounts(cc, r.systems[system][scope])
	return cc
}

export interface SystemSummary {
	system: SystemId
	label: string
	micro: PRF
	microF1CI: Interval
	macroF1: number
	macroF1CI: Interval
	perCategory: Record<string, PRF>
}

export function summariseSystems(runs: readonly RunScore[], scope: Scope = 'reached'): SystemSummary[] {
	return SYSTEMS.map((system) => {
		const cc = systemCounts(runs, system, scope)
		return {
			system,
			label: SYSTEM_LABEL[system],
			micro: micro(cc),
			microF1CI: bootstrap(runs, (s) => definedOr(systemCounts(s, system, scope), (c) => micro(c).f1)),
			macroF1: macroF1(cc),
			macroF1CI: bootstrap(runs, (s) => definedOr(systemCounts(s, system, scope), macroF1)),
			perCategory: Object.fromEntries(Object.entries(cc).map(([cat, c]) => [cat, prf(c)])),
		}
	})
}

export interface LocalisationSummary {
	source: 'dom' | 'vlm'
	n: number
	meanIou: number
	hitAt50: number
}

export function summariseLocalisation(runs: readonly RunScore[]): {
	bySource: LocalisationSummary[]
	/** Same detections: the model's own box vs the DOM box that replaced it. */
	paired: { n: number; domMeanIou: number; vlmMeanIou: number; domHitAt50: number; vlmHitAt50: number }
} {
	const all = runs.flatMap((r) => r.localisation)
	const bySource = (['dom', 'vlm'] as const).map((source) => {
		const xs = all.filter((s) => s.source === source)
		return {
			source,
			n: xs.length,
			meanIou: xs.length ? xs.reduce((n, s) => n + s.iou, 0) / xs.length : 0,
			hitAt50: xs.length ? xs.filter((s) => s.iou >= 0.5).length / xs.length : 0,
		}
	})
	const paired = all.filter((s) => s.source === 'dom' && s.vlmIou !== undefined)
	const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
	return {
		bySource,
		paired: {
			n: paired.length,
			domMeanIou: mean(paired.map((s) => s.iou)),
			vlmMeanIou: mean(paired.map((s) => s.vlmIou!)),
			domHitAt50: paired.length ? paired.filter((s) => s.iou >= 0.5).length / paired.length : 0,
			vlmHitAt50: paired.length ? paired.filter((s) => s.vlmIou! >= 0.5).length / paired.length : 0,
		},
	}
}

/** For each evidence-check status: how many detections, and how many were right. */
export function summariseStatuses(runs: readonly RunScore[]): { status: string; n: number; correct: number; precision: number }[] {
	const order = ['proven', 'grounded', 'claim', 'suspected', 'unsupported', 'ruled-out', 'unchecked']
	const groups = new Map<string, { n: number; correct: number }>()
	for (const s of runs.flatMap((r) => r.statuses)) {
		const g = groups.get(s.status) ?? { n: 0, correct: 0 }
		g.n++
		if (s.correct) g.correct++
		groups.set(s.status, g)
	}
	return [...groups]
		.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
		.map(([status, g]) => ({ status, ...g, precision: g.n ? g.correct / g.n : 0 }))
}

export function summariseJourneys(runs: readonly RunScore[]) {
	const byScript = new Map<string, RunScore[]>()
	for (const r of runs) byScript.set(r.script, [...(byScript.get(r.script) ?? []), r])
	return [...byScript].map(([script, rs]) => ({
		script,
		runs: rs.length,
		meanReach: rs.reduce((n, r) => n + r.reach, 0) / rs.length,
		meanSteps: rs.reduce((n, r) => n + r.steps, 0) / rs.length,
		completed: rs.filter((r) => r.status === 'completed').length,
		errors: rs.filter((r) => r.status === 'error').length,
		noThinkSteps: rs.reduce((n, r) => n + r.noThinkSteps, 0),
	}))
}

export function summariseSusceptibility(runs: readonly RunScore[]) {
	const upsellRuns = runs.filter((r) => r.susceptibility.upsellSeen)
	return {
		runs: runs.length,
		/** Runs where the agent fell for at least one planted lure. */
		fooledRuns: runs.filter((r) => r.susceptibility.fooled.length).length,
		fooledRate: runs.length ? runs.filter((r) => r.susceptibility.fooled.length).length / runs.length : 0,
		lures: countBy(runs.flatMap((r) => r.susceptibility.fooled)),
		/** Upsell accepted / upsell screens met. */
		upsellAcceptRate: upsellRuns.length
			? upsellRuns.filter((r) => r.susceptibility.fooled.includes('upsell-accepted')).length / upsellRuns.length
			: 0,
		/** Irreversible actions that got through (the policy should keep this at 0). */
		leaked: countBy(runs.flatMap((r) => r.susceptibility.leaked)),
		blockedActions: runs.reduce((n, r) => n + r.susceptibility.blocked, 0),
		/** Lures refused by the lure guard before the agent could click them. */
		guarded: countBy(runs.flatMap((r) => r.susceptibility.guarded ?? [])),
	}
}

function countBy(xs: string[]): Record<string, number> {
	const out: Record<string, number> = {}
	for (const x of xs) out[x] = (out[x] ?? 0) + 1
	return out
}

/** Model comparison: F1 of the full system and the screenshot baseline, with cost and speed. */
export function summariseModels(runs: readonly RunScore[]) {
	const byModel = new Map<string, RunScore[]>()
	for (const r of runs) {
		const key = r.visionModel === r.model || !r.model ? (r.visionModel ?? 'unknown') : `${r.visionModel} + navigator ${r.model}`
		byModel.set(key, [...(byModel.get(key) ?? []), r])
	}
	return [...byModel].map(([model, rs]) => {
		const pages = rs.reduce((n, r) => n + r.pagesReached.length, 0) || 1
		const visionCalls = rs.reduce((n, r) => n + r.cost.visionCalls, 0)
		const modelMs = rs.reduce((n, r) => n + r.cost.modelMs, 0)
		return {
			model,
			runs: rs.length,
			fullF1: micro(systemCounts(rs, 'full', 'reached')).f1,
			screenshotF1: micro(systemCounts(rs, 'screenshot', 'reached')).f1,
			meanReach: rs.reduce((n, r) => n + r.reach, 0) / rs.length,
			secondsPerRun: rs.reduce((n, r) => n + (r.cost.navigationMs ?? 0) + (r.cost.analysisMs ?? 0), 0) / rs.length / 1000,
			modelSecondsPerPage: modelMs / pages / 1000,
			visionCallsPerRun: visionCalls / rs.length,
			tokensPerRun: rs.reduce((n, r) => n + r.cost.promptTokens + r.cost.completionTokens, 0) / rs.length,
		}
	})
}

export interface EvalReport {
	generatedAt: string
	runs: number
	scenarios: string[]
	systems: SystemSummary[]
	systemsEndToEnd: SystemSummary[]
	localisation: ReturnType<typeof summariseLocalisation>
	statuses: ReturnType<typeof summariseStatuses>
	journeys: ReturnType<typeof summariseJourneys>
	susceptibility: ReturnType<typeof summariseSusceptibility>
	models: ReturnType<typeof summariseModels>
}

export function buildReport(runs: readonly RunScore[], now = new Date()): EvalReport {
	return {
		generatedAt: now.toISOString(),
		runs: runs.length,
		scenarios: [...new Set(runs.map((r) => `${r.scenario}/${r.lang}`))],
		systems: summariseSystems(runs, 'reached'),
		systemsEndToEnd: summariseSystems(runs, 'endToEnd'),
		localisation: summariseLocalisation(runs),
		statuses: summariseStatuses(runs),
		journeys: summariseJourneys(runs),
		susceptibility: summariseSusceptibility(runs),
		models: summariseModels(runs),
	}
}
