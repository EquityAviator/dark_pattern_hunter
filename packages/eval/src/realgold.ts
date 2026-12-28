/**
 * Real-page gold set (Phase 9, docs/evaluation-protocol.md §2.3).
 *
 * Unit: one captured page (journey step) × category. The human says which
 * categories are visibly present on the screenshot, without seeing DPH's
 * output; each system's categories for that step are compared with it.
 * Cohen's κ measures agreement between two annotators on the same decisions.
 */
import { type CaptureDetection, type JourneyRecord, isReported } from '@darkpatternhunter/agent'
import { DARK_PATTERN_TAXONOMY } from '@darkpatternhunter/domain'

import { type CategoryCounts, type SystemId } from './score'

/** A captured page: which run, which step (and its first screenshot). */
export interface RealPage {
	/** Stable key, `<site>/<step index>`. */
	key: string
	site: string
	stepIndex: number
	url: string
}

/** One annotator's labels: page key → categories present (absent key = not annotated). */
export interface Annotation {
	annotator: string
	labels: Record<string, string[]>
	/** Pages the annotator could not judge (blank, captcha …), with the reason. */
	skipped?: Record<string, string>
	notes?: Record<string, string>
}

/** Every step with a screenshot is one page to annotate. */
export function realPages(site: string, record: JourneyRecord): RealPage[] {
	return record.steps.flatMap((s, i) => (s.screenshots?.length ? [{ key: `${site}/${i}`, site, stepIndex: i, url: s.url }] : []))
}

const confident = (d: CaptureDetection, min: number) => d.confidence >= min

/** Categories a system reported on one step of a real journey. */
export function stepCategories(record: JourneyRecord, stepIndex: number, system: SystemId, minConfidence = 0.5): Set<string> {
	const vision = (record.vision?.detections ?? []).filter((d) => d.stepIndex === stepIndex && confident(d, minConfidence))
	const out = new Set<string>()
	const add = (ds: readonly CaptureDetection[]) => ds.forEach((d) => out.add(d.category))
	const instruments = () => {
		for (const f of record.analysis?.findings ?? []) if (f.evidence.some((e) => e.stepIndex === stepIndex)) out.add(f.category)
	}
	if (system === 'screenshot') add((record.evaluation?.baseline ?? []).filter((d) => d.stepIndex === stepIndex && confident(d, minConfidence)))
	if (system === 'journey') add(vision)
	if (system === 'checked' || system === 'full') add(vision.filter(isReported))
	if (system === 'instruments' || system === 'full') instruments()
	return out
}

/** Page × category counts of a system against one annotator (skipped / unannotated pages left out). */
export function scoreRealPages(
	pages: readonly { page: RealPage; record: JourneyRecord }[],
	gold: Annotation,
	system: SystemId,
	minConfidence = 0.5
): { counts: CategoryCounts; perSite: Record<string, CategoryCounts>; pages: number } {
	const counts: CategoryCounts = {}
	const perSite: Record<string, CategoryCounts> = {}
	let n = 0
	const bump = (cc: CategoryCounts, c: string, k: 'tp' | 'fp' | 'fn') => {
		;(cc[c] ??= { tp: 0, fp: 0, fn: 0 })[k]++
	}
	for (const { page, record } of pages) {
		const truth = gold.labels[page.key]
		if (!truth || gold.skipped?.[page.key]) continue
		n++
		const site = (perSite[page.site] ??= {})
		const pred = stepCategories(record, page.stepIndex, system, minConfidence)
		const t = new Set(truth)
		for (const c of DARK_PATTERN_TAXONOMY) {
			const k = t.has(c) && pred.has(c) ? 'tp' : pred.has(c) ? 'fp' : t.has(c) ? 'fn' : null
			if (!k) continue
			bump(counts, c, k)
			bump(site, c, k)
		}
	}
	return { counts, perSite, pages: n }
}

/** Cohen's κ for two raters' binary decisions. NaN when chance agreement is 1. */
export function kappa(pairs: readonly [boolean, boolean][]): { kappa: number; agreement: number; n: number } {
	const n = pairs.length
	if (!n) return { kappa: Number.NaN, agreement: Number.NaN, n }
	let agree = 0
	let a1 = 0
	let b1 = 0
	for (const [a, b] of pairs) {
		if (a === b) agree++
		if (a) a1++
		if (b) b1++
	}
	const po = agree / n
	const pe = (a1 / n) * (b1 / n) + (1 - a1 / n) * (1 - b1 / n)
	return { kappa: pe === 1 ? Number.NaN : (po - pe) / (1 - pe), agreement: po, n }
}

/**
 * Agreement between two annotators on the pages both labelled (and neither
 * skipped): κ pooled over page × category, and per category where at least one
 * of them used it.
 */
export function agreement(a: Annotation, b: Annotation) {
	const keys = Object.keys(a.labels).filter((k) => b.labels[k] && !a.skipped?.[k] && !b.skipped?.[k])
	const decisions = (c: string) => keys.map((k) => [a.labels[k].includes(c), b.labels[k].includes(c)] as [boolean, boolean])
	const pooled = kappa(DARK_PATTERN_TAXONOMY.flatMap((c) => decisions(c)))
	const perCategory = DARK_PATTERN_TAXONOMY.map((c) => {
		const d = decisions(c)
		return { category: c, used: d.some(([x, y]) => x || y), ...kappa(d) }
	}).filter((x) => x.used)
	return { pages: keys.length, pooled, perCategory }
}
