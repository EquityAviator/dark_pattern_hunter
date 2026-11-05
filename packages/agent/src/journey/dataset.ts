/**
 * Journey → dataset entries — Dark Pattern Hunter.
 *
 * Each captured journey page becomes one dataset entry in the extension's
 * dataset format (one training image per viewport screenshot), so the
 * existing review UI and the COCO / YOLO / UI-TARS / training-JSON exporters
 * work unchanged. Labels per screenshot:
 *   - vision detections on that capture, after the proven-vs-claimed check
 *     (`verify.ts`): ruled-out and unsupported ones are left out, located ones
 *     carry the page element's box (`bboxSource: 'dom'`), the rest the model's
 *     (`'vlm'`), and each records its `verification` status;
 *   - flow findings whose witness is a page element present in the capture —
 *     a pre-ticked box, a popup, a shaming decline button — boxed from the
 *     DOM (`bboxSource: 'dom'`).
 * Multi-page findings (drip pricing, cart diff, forced sign-in, timer resets,
 * cancellation steps) have no single box; they travel in `journey.flowFindings`
 * on the entry where the pattern was concluded.
 */
import type { EvidenceRect } from '@darkpatternhunter/page-controller'

import { type PixelBox, iou, nearestShot, pageRectToShot, toPixelBox, viewportRectToShot } from './geometry'
import { popupSignature } from './observe'
import type {
	CaptureDetection,
	ClaimStatus,
	JourneyFinding,
	JourneyRecord,
	JourneyStepRecord,
	LedgerRow,
	MilestoneId,
} from './types'

export type { PixelBox }

export interface JourneyAutoLabel {
	category: string
	bbox: PixelBox
	confidence: number
	model: string
	description?: string
	severity?: 'low' | 'medium' | 'high' | 'critical'
	location?: string
	evidence?: string
	viewportIndex: number
	viewportScrollY: number
	viewportWidth: number
	viewportHeight: number
	viewportId: string
	bboxSource: 'dom' | 'vlm'
	/** Proven-vs-claimed status of a vision label; `instrument` for labels built from instrument findings. */
	verification?: ClaimStatus | 'instrument'
}

export interface JourneyDatasetMeta {
	journeyId: string
	scriptId: string
	stepIndex: number
	stepCount: number
	milestones: MilestoneId[]
	/** The agent's actions up to this page (what led here). */
	path: string[]
	/** Multi-page findings concluded on this page (no single box). */
	flowFindings: JourneyFinding[]
	ledger?: LedgerRow
}

/** Structurally the extension's `DatasetEntry` (utils/datasetDB.ts) plus `journey`. */
export interface JourneyDatasetEntry {
	id: string
	url: string
	timestamp: number
	screenshot?: string
	dom?: string
	auto_labels: JourneyAutoLabel[]
	status: 'raw' | 'auto'
	patterns: never[]
	viewport_screenshots: {
		screenshot: string
		patterns: JourneyAutoLabel[]
		viewportWidth: number
		viewportHeight: number
		scrollY: number
		devicePixelRatio: number
		stepLabel: string
		phase: 'scan'
	}[]
	metadata: {
		pageTitle: string
		viewport: { width: number; height: number }
		userAgent?: string
		researchContext: {
			isPakistaniEcommerce?: boolean
			siteName?: string
			modelUsed?: string
			analysisVersion: string
		}
		agentLoop: { steps: string[]; screenshotCount: number; viewportCount: number; usedVision: boolean }
	}
	summary: { total_patterns: number; prevalence_score: number; primary_categories: string[] }
	journey: JourneyDatasetMeta
}

/** journey-v2: taxonomy 2.0 labels; vision labels verified, with DOM boxes where located. */
export const JOURNEY_DATASET_VERSION = 'journey-v2'
const INSTRUMENT_MODEL = 'dph-journey-instruments'

export interface JourneyDatasetOptions {
	userAgent?: string
	/** Site classifier (the extension's Pakistani e-commerce list). */
	siteName?: (url: string) => string | null
	/** Only labels at or above this confidence go into the entry. */
	minConfidence?: number
}

function severityOf(s: string | undefined): JourneyAutoLabel['severity'] {
	return s === 'low' || s === 'medium' || s === 'high' || s === 'critical' ? s : undefined
}

function describeStep(step: JourneyStepRecord): string {
	if (!step.action) return 'start'
	const input = step.action.input as Record<string, unknown> | undefined
	const detail = input && Object.keys(input).length ? ` ${JSON.stringify(input).slice(0, 120)}` : ''
	return `${step.action.tool}${detail}`
}

/** DOM boxes for findings whose witness is an element on this step's page. */
function groundFinding(
	finding: JourneyFinding,
	step: JourneyStepRecord
): { shotIndex: number; bbox: PixelBox }[] {
	const snap = step.evidence
	if (!snap || !step.screenshots.length) return []
	const witness = finding.evidence.find((e) => e.stepIndex === step.index)?.text
	if (!witness) return []
	const out: { shotIndex: number; bbox: PixelBox }[] = []
	const addPageRect = (rect: EvidenceRect) => {
		step.screenshots.forEach((shot, shotIndex) => {
			const bbox = pageRectToShot(rect, shot, snap.viewport)
			if (bbox) out.push({ shotIndex, bbox })
		})
	}

	if (finding.instrument === 'consent-defaults') {
		const control = snap.formControls.find((c) => c.label && witness.startsWith(c.label.slice(0, 60)))
		if (control) addPageRect(control.pageRect)
		return out
	}

	// Page witnesses quote the text they measured: box the element or text block holding it.
	if (finding.instrument === 'legibility' || finding.instrument === 'choice-prominence' || finding.instrument === 'copy-cues') {
		const w = witness.trim()
		const el = snap.elements.find((e) => e.text && e.text.trim() === w)
		const block = snap.textBlocks?.find((b) => b.text.trim() === w) ?? snap.textBlocks?.find((b) => w.length >= 8 && b.text.includes(w))
		if (el) addPageRect(el.pageRect)
		else if (block) addPageRect(block.pageRect)
		return out
	}

	if (finding.instrument === 'popup-registry') {
		if (finding.category === 'Confirmshaming') {
			const el = snap.elements.find((e) => e.text && e.text.trim() === witness.trim())
			if (el) {
				addPageRect(el.pageRect)
				return out
			}
		}
		// Popups are fixed layers: their rect is in viewport space at snapshot time.
		const sig = popupSignature(witness)
		const overlay = snap.overlays.find((o) => sig && popupSignature(o.text).startsWith(sig.slice(0, 40)))
		if (!overlay) return out
		const shotIndex = nearestShot(step, snap.viewport.scrollY)
		out.push({ shotIndex, bbox: viewportRectToShot(overlay.rect, step.screenshots[shotIndex], snap.viewport) })
	}
	return out
}

/** The step a multi-page finding is attached to: its last evidence step. */
function concludingStep(f: JourneyFinding): number {
	return Math.max(...f.evidence.map((e) => e.stepIndex))
}

export function journeyToDatasetEntries(
	record: JourneyRecord,
	options: JourneyDatasetOptions = {}
): JourneyDatasetEntry[] {
	const minConfidence = options.minConfidence ?? 0.5
	const findings = record.analysis?.findings ?? []
	const vision = record.vision?.detections ?? []
	const model = record.visionModelName ?? record.modelName ?? 'unknown'
	const out: JourneyDatasetEntry[] = []

	for (const step of record.steps) {
		if (!step.screenshots.length) continue
		const viewport = step.evidence?.viewport ?? {
			width: step.screenshots[0].width,
			height: step.screenshots[0].height,
			scrollX: 0,
			scrollY: 0,
			scrollHeight: step.screenshots[0].height,
			devicePixelRatio: 1,
		}
		const labelsPerShot: JourneyAutoLabel[][] = step.screenshots.map(() => [])
		const base = (shotIndex: number) => ({
			viewportIndex: shotIndex,
			viewportScrollY: step.screenshots[shotIndex].scrollY,
			viewportWidth: viewport.width,
			viewportHeight: viewport.height,
			viewportId: `${record.id}_${step.index}_${shotIndex}`,
		})

		const visionLabels: JourneyAutoLabel[] = []
		for (const d of vision.filter((v: CaptureDetection) => v.stepIndex === step.index)) {
			if (!d.bbox || d.confidence < minConfidence || !labelsPerShot[d.shotIndex]) continue
			const status = d.check?.status
			if (status === 'ruled-out' || status === 'unsupported' || status === 'suspected') continue
			visionLabels.push({
				category: d.category,
				bbox: toPixelBox(d.bbox),
				// An instrument-backed label is as reliable as the instrument.
				confidence: status === 'proven' ? Math.max(d.confidence, 0.9) : d.confidence,
				model,
				description: d.check ? `${d.description} [${status}: ${d.check.reason}]` : d.description,
				severity: severityOf(d.severity),
				evidence: d.evidence,
				location: `journey step ${step.index + 1}`,
				bboxSource: d.bboxSource ?? 'vlm',
				verification: status,
				...base(d.shotIndex),
			})
		}

		const stepFindings: JourneyFinding[] = []
		for (const f of findings) {
			const boxes = f.evidence.some((e) => e.stepIndex === step.index) ? groundFinding(f, step) : []
			for (const { shotIndex, bbox } of boxes) {
				labelsPerShot[shotIndex].push({
					category: f.category,
					bbox,
					confidence: f.strength === 'proven' ? 0.95 : 0.75,
					model: INSTRUMENT_MODEL,
					description: f.explanation,
					severity: f.strength === 'proven' ? 'high' : 'medium',
					evidence: f.evidence.find((e) => e.stepIndex === step.index)?.text,
					location: f.title,
					bboxSource: 'dom',
					verification: 'instrument',
					...base(shotIndex),
				})
			}
			if (!boxes.length && concludingStep(f) === step.index) stepFindings.push(f)
		}

		// A vision label that repeats an instrument label (same category, same place) is dropped.
		for (const v of visionLabels) {
			const shotLabels = labelsPerShot[v.viewportIndex]
			const repeats = shotLabels.some(
				(l) => l.verification === 'instrument' && l.category === v.category && iou(l.bbox, v.bbox) > 0.5
			)
			if (!repeats) shotLabels.push(v)
		}

		const labels = labelsPerShot.flat()
		const proven = labels.filter((l) => l.confidence >= 0.8).length
		const site = options.siteName?.(step.url) ?? undefined
		out.push({
			id: `${record.id}-step${step.index}`,
			url: step.url,
			timestamp: Date.parse(step.at) || Date.now(),
			screenshot: `data:image/png;base64,${step.screenshots[0].data}`,
			dom: step.evidence?.visibleText.slice(0, 10_000),
			auto_labels: labels,
			status: labels.length || stepFindings.length ? 'auto' : 'raw',
			patterns: [],
			viewport_screenshots: step.screenshots.map((shot, i) => ({
				screenshot: `data:image/png;base64,${shot.data}`,
				patterns: labelsPerShot[i],
				viewportWidth: viewport.width,
				viewportHeight: viewport.height,
				scrollY: shot.scrollY,
				devicePixelRatio: shot.width / Math.max(1, viewport.width),
				stepLabel: `journey-${record.scriptId}-step${step.index}${step.milestones.length ? `-${step.milestones.join('+')}` : ''}-${i}`,
				phase: 'scan',
			})),
			metadata: {
				pageTitle: step.title,
				viewport: { width: viewport.width, height: viewport.height },
				userAgent: options.userAgent,
				researchContext: {
					isPakistaniEcommerce: site ? true : undefined,
					siteName: site,
					modelUsed: model,
					analysisVersion: JOURNEY_DATASET_VERSION,
				},
				agentLoop: {
					steps: record.steps.slice(0, step.index + 1).map(describeStep),
					screenshotCount: step.screenshots.length,
					viewportCount: step.screenshots.length,
					usedVision: !!record.vision && record.vision.status !== 'skipped',
				},
			},
			summary: {
				total_patterns: labels.length + stepFindings.length,
				prevalence_score: labels.length ? proven / labels.length : 0,
				primary_categories: [...new Set([...labels.map((l) => l.category), ...stepFindings.map((f) => f.category)])].slice(0, 3),
			},
			journey: {
				journeyId: record.id,
				scriptId: record.scriptId,
				stepIndex: step.index,
				stepCount: record.steps.length,
				milestones: step.milestones,
				path: record.steps.slice(1, step.index + 1).map(describeStep),
				flowFindings: stepFindings,
				ledger: record.analysis?.ledger.find((r) => r.stepIndex === step.index),
			},
		})
	}

	// A flow finding concluded on a step without captures goes to the last entry.
	const placed = new Set(out.flatMap((e) => e.journey.flowFindings.map((f) => f.id)))
	const grounded = new Set(
		out.flatMap((e) => e.auto_labels.filter((l) => l.bboxSource === 'dom').map((l) => l.location))
	)
	const leftover = findings.filter((f) => !placed.has(f.id) && !grounded.has(f.title))
	if (leftover.length && out.length) {
		const last = out[out.length - 1]
		last.journey.flowFindings.push(...leftover)
		last.status = 'auto'
		last.summary.total_patterns += leftover.length
	}
	return out
}
