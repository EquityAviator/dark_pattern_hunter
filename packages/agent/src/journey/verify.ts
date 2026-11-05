/**
 * Proven vs claimed — Dark Pattern Hunter (Phase 4).
 *
 * A vision model's detection is a claim. This module checks each one against
 * what the journey actually measured on that page:
 *
 *   1. Locate it. The words the model quoted are matched against the page's
 *      text blocks, interactive elements, form controls and popups (evidence
 *      snapshot). The best match's DOM rect becomes the detection's box, so
 *      boxes come from the page, not from model pixels (research report:
 *      "localise through DOM elements rather than VLM pixels").
 *   2. Back or contradict it. A deterministic instrument finding of the same
 *      (or a closely related) category on that page proves it; DOM state that
 *      contradicts it rules it out; quoted text that is nowhere on the page
 *      makes it unsupported.
 *
 * The result is `CaptureDetection.check` (see `ClaimStatus` in types.ts).
 * Escalating from claim to proven always needs an instrument reading, never
 * the model's confidence (Mathur et al.'s dark vs. deceptive split).
 */
import type { EvidenceRect, EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import {
	type PixelBox,
	boxArea,
	containsCentre,
	fromPixelBox,
	iou,
	pageRectToShot,
	toPixelBox,
	unionBox,
	viewportRectToShot,
} from './geometry'
import type {
	CaptureDetection,
	ClaimStatus,
	DetectionCheck,
	JourneyFinding,
	JourneyRecord,
	JourneyStepRecord,
} from './types'

/** Words that describe position or UI in general, not the page's own text. */
const STOP_WORDS = new Set(
	'the a an and or of to in on for with is are this that it its at by from as be near top bottom left right middle center centre above below next page button link text label banner section area box card header footer modal popup shows showing says saying displayed visible element icon image near'.split(
		' '
	)
)

/** Lower-case words (letters / digits, any script) worth matching. */
export function tokens(text: string): string[] {
	const out: string[] = []
	for (const m of text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
		const w = m[0]
		if (STOP_WORDS.has(w)) continue
		if (w.length < 2 && !/\d/.test(w)) continue
		out.push(w)
	}
	return out
}

/** Prefer the words inside quotes when the model quoted page text. */
function quotedTokens(evidence: string): string[] {
	const quoted = [...evidence.matchAll(/["“”'‘’«»]([^"“”'‘’«»]{2,})["“”'‘’«»]/g)].map((m) => m[1]).join(' ')
	const q = tokens(quoted)
	return q.length >= 2 ? q : tokens(evidence)
}

interface Candidate {
	kind: 'text' | 'element' | 'control' | 'overlay'
	text: string
	box: PixelBox
	/** For form controls: is it ticked / selected? */
	checked?: boolean
	controlType?: string
}

function candidatesInShot(step: JourneyStepRecord, shotIndex: number): Candidate[] {
	const snap = step.evidence
	const shot = step.screenshots[shotIndex]
	if (!snap || !shot) return []
	const out: Candidate[] = []
	const add = (kind: Candidate['kind'], text: string, rect: EvidenceRect, fixed = false, extra: Partial<Candidate> = {}) => {
		if (!text) return
		const box = pageRectToShot(rect, shot, snap.viewport, fixed)
		if (box) out.push({ kind, text, box, ...extra })
	}
	for (const b of snap.textBlocks ?? []) add('text', b.text, b.pageRect, b.fixed)
	for (const e of snap.elements) add('element', e.text || e.attributes['aria-label'] || '', e.pageRect)
	for (const c of snap.formControls) {
		if (!c.visible) continue
		add('control', c.label, c.pageRect, false, {
			checked: c.type === 'select' ? undefined : c.checked,
			controlType: c.type,
		})
	}
	// Popups are viewport layers recorded at the snapshot's scroll position.
	if (Math.abs(shot.scrollY - snap.viewport.scrollY) < 4) {
		for (const o of snap.overlays) out.push({ kind: 'overlay', text: o.text, box: viewportRectToShot(o.rect, shot, snap.viewport) })
	}
	return out
}

interface Located {
	candidate: Candidate
	box: PixelBox
	score: number
}

/** Best page element for the detection's quoted words (and, when given, its model box). */
function locate(d: CaptureDetection, candidates: Candidate[], evTokens: string[]): Located | undefined {
	if (!evTokens.length) return undefined
	const ev = new Set(evTokens)
	const vlm = d.bbox ? toPixelBox(d.bbox) : undefined
	let best: Located | undefined
	for (const c of candidates) {
		const ct = [...new Set(tokens(c.text))]
		if (!ct.length) continue
		const overlap = ct.filter((t) => ev.has(t)).length
		// One strong word is enough only for one-word elements ("×", "Rs. 499" counts as two).
		const needed = ct.length === 1 ? 1 : Math.min(2, ev.size)
		if (overlap < needed) continue
		const coverCandidate = overlap / ct.length
		const coverEvidence = overlap / ev.size
		let score = 0.55 * coverCandidate + 0.45 * coverEvidence
		if (vlm) score += 0.3 * iou(vlm, c.box) + (containsCentre(vlm, c.box) ? 0.15 : 0)
		if (c.kind === 'overlay') score -= 0.1 // popups are large; prefer what is inside them
		if (score < 0.55) continue
		if (!best || score > best.score + 1e-6 || (Math.abs(score - best.score) < 1e-6 && boxArea(c.box) < boxArea(best.box))) {
			best = { candidate: c, box: c.box, score }
		}
	}
	return best
}

/** Instrument categories that back a vision category (same mechanism, other label). */
const RELATED: Record<string, string[]> = {
	Sneaking: ['Hidden Information'],
	'Hidden Information': ['Sneaking'],
	Bundling: ['Preselection'],
	'Subscription Trap': ['Preselection'],
	'Roach Motel': ['Obstruction'],
	Obstruction: ['Roach Motel'],
	'Interface Interference': ['Preselection'],
}

function backingFindings(d: CaptureDetection, findings: readonly JourneyFinding[]): { same: JourneyFinding[]; related: JourneyFinding[] } {
	const onStep = (f: JourneyFinding) =>
		f.evidence.some((e) => e.stepIndex === d.stepIndex) ||
		// Nagging is a cross-page fact: the same popup anywhere in the journey proves it.
		(f.category === 'Nagging' && d.category === 'Nagging')
	const same = findings.filter((f) => f.category === d.category && onStep(f))
	const related = findings.filter((f) => (RELATED[d.category] ?? []).includes(f.category) && onStep(f))
	return { same, related }
}

const PRESELECTION_LIKE = new Set(['Preselection', 'Bundling', 'Subscription Trap'])

function check(
	status: ClaimStatus,
	reason: string,
	textMatch: number,
	findingIds?: string[]
): DetectionCheck {
	return { status, reason, textMatch: Math.round(textMatch * 100) / 100, ...(findingIds?.length ? { findingIds } : {}) }
}

/** Check one detection against its page. Returns the detection with `check` (and a DOM box when located). */
export function verifyDetection(
	d: CaptureDetection,
	step: JourneyStepRecord | undefined,
	findings: readonly JourneyFinding[]
): CaptureDetection {
	const snap: EvidenceSnapshot | undefined = step?.evidence
	const evTokens = quotedTokens(`${d.evidence}`)
	const pageWords = new Set(tokens(snap?.visibleText ?? ''))
	const textMatch = evTokens.length ? evTokens.filter((t) => pageWords.has(t)).length / evTokens.length : 0

	const located = step && snap ? locate(d, candidatesInShot(step, d.shotIndex), evTokens) : undefined
	const out: CaptureDetection = { ...d }
	if (located) {
		let box = located.box
		// A ticked box: frame the control together with its label text.
		if (located.candidate.kind === 'control' && step) {
			const label = locate(
				{ ...d, bbox: fromPixelBox(located.box) },
				candidatesInShot(step, d.shotIndex).filter((c) => c.kind === 'text'),
				tokens(located.candidate.text)
			)
			if (label && Math.abs(label.box[1] - box[1]) < 60) box = unionBox(box, label.box)
		}
		out.vlmBbox = d.bbox
		out.bbox = fromPixelBox(box)
		out.bboxSource = 'dom'
	} else if (d.bbox) {
		out.bboxSource = 'vlm'
	}

	// 1. Contradicted by the page.
	const control = located?.candidate.kind === 'control' ? located.candidate : undefined
	if (PRESELECTION_LIKE.has(d.category) && control && control.checked === false && /checkbox|radio|switch/.test(control.controlType ?? '')) {
		out.check = check('ruled-out', `The ${control.controlType} "${control.text.slice(0, 60)}" is not ticked on the page.`, textMatch)
		return out
	}
	if (d.category === 'Forced Action' && step?.observation?.guestOption) {
		out.check = check('ruled-out', 'The page offers a guest option, so an account is not forced.', textMatch)
		return out
	}

	// 2. Backed by an instrument.
	const { same, related } = backingFindings(d, findings)
	if (same.length || related.length) {
		const f = same[0] ?? related[0]
		const as = same.length ? '' : ` (the instruments file it as ${f.category})`
		out.check = check(
			'proven',
			`${f.strength === 'proven' ? 'Proven' : 'Backed'} by the ${f.instrument} instrument: ${f.title}${as}.`,
			textMatch,
			[...same, ...related].map((x) => x.id)
		)
		return out
	}
	if (PRESELECTION_LIKE.has(d.category) && control?.checked === true) {
		out.check = check('proven', `The ${control.controlType} "${control.text.slice(0, 60)}" is ticked in the page when it loads.`, textMatch)
		return out
	}

	// 3. Not even on the page.
	if (!located && evTokens.length >= 3 && textMatch < 0.34) {
		out.check = check(
			'unsupported',
			'The quoted text is not in the page text (it may be inside an image, or the model got it wrong).',
			textMatch
		)
		return out
	}
	// 4. An instrument measures this category on the page and found nothing: suspected.
	if (WITNESSED_CATEGORIES.has(d.category) && step?.observation) {
		out.check = check(
			'suspected',
			'An instrument checks this pattern on the page and found nothing, so it is shown as suspected and not reported.',
			textMatch
		)
		return out
	}
	// 5. Only the model can see this category (e.g. a fake "was" price): located or claimed.
	out.check = located
		? check('grounded', 'Found on the page and boxed from it; no instrument can prove this pattern on its own.', textMatch)
		: check('claim', "The model's reading only; it could not be tied to one element on the page.", textMatch)
	return out
}

/**
 * Categories a deterministic instrument measures on every page (observe.ts /
 * analyze.ts). A vision claim in one of these that no instrument backs is
 * `suspected`. Reference Pricing is the one category left to the model: one
 * visit cannot prove a "was" price fake.
 */
export const WITNESSED_CATEGORIES: ReadonlySet<string> = new Set([
	'Nagging',
	'Scarcity & Popularity',
	'FOMO / Urgency',
	'Disguised Ads',
	'False Hierarchy',
	'Interface Interference',
	'Misdirection',
	'Hard To Close',
	'Obstruction',
	'Bundling',
	'Sneaking',
	'Hidden Information',
	'Subscription Trap',
	'Roach Motel',
	'Confirmshaming',
	'Forced Action',
	'Gamification Pressure',
	'Preselection',
])

/** Does DPH report this detection (counts, dataset, audit)? */
export const isReported = (d: CaptureDetection): boolean =>
	!d.check || (d.check.status !== 'ruled-out' && d.check.status !== 'unsupported' && d.check.status !== 'suspected')

/** Check every vision detection of a journey. */
export function verifyDetections(record: JourneyRecord, detections: readonly CaptureDetection[]): CaptureDetection[] {
	const findings = record.analysis?.findings ?? []
	return detections.map((d) => verifyDetection(d, record.steps[d.stepIndex], findings))
}

export type CheckCounts = Record<ClaimStatus, number>

export function countChecks(detections: readonly CaptureDetection[]): CheckCounts {
	const counts: CheckCounts = { proven: 0, grounded: 0, claim: 0, suspected: 0, unsupported: 0, 'ruled-out': 0 }
	for (const d of detections) if (d.check) counts[d.check.status]++
	return counts
}
