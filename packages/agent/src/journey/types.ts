/**
 * Journey layer types — Dark Pattern Hunter.
 *
 * A journey script tells the navigator agent WHAT flow to walk (its goal) and
 * tells the runner WHAT to observe on the way (milestones), WHEN to stop, and
 * which actions are off-limits. The agent decides HOW to click through a
 * particular site.
 */
import type { DarkPatternCategory } from '@darkpatternhunter/domain'
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import type { StepObservation, StockClaim, TimerObservation } from './observe'
import type { LureKind } from './lure-guard'
import type { PaymentProbe, ReferencePrice } from './pricing'

/** Page states a journey cares about. */
export type MilestoneId =
	| 'home'
	| 'listing'
	| 'product'
	| 'cart'
	| 'login-gate'
	| 'checkout'
	| 'shipping'
	| 'payment'
	| 'signup'
	| 'pricing'
	| 'account'
	| 'cancellation'
	| 'popup'
	| 'captcha'

export interface MilestoneRule {
	id: MilestoneId
	/** Any match on the URL (path + query) counts as strong evidence. */
	urlHints?: RegExp[]
	/** Phrases on the page; `minTextHits` of them must appear. */
	textHints?: RegExp[]
	minTextHits?: number
	/** Form-control signals (e.g. password field ⇒ login/signup). */
	requiresControl?: (snapshot: EvidenceSnapshot) => boolean
	/** The control check alone is enough (no URL / text hit needed). */
	controlSufficient?: boolean
}

/** What the runner captures when a milestone is reached. */
export type CaptureMode = 'viewport' | 'all-viewports'

export interface ScriptMilestone {
	id: MilestoneId
	capture: CaptureMode
	/** Reaching this milestone ends the journey (after capture). */
	terminal?: boolean
}

export type InstrumentId =
	| 'price-ledger'
	| 'cart-diff'
	| 'consent-defaults'
	| 'popup-registry'
	| 'step-counter'
	| 'gate-detector'
	| 'timer-probe'
	/** Fine print and low-contrast text (font size, contrast ratio). */
	| 'legibility'
	/** Size of the "yes" control against the "no" control. */
	| 'choice-prominence'
	/** Wording cues: streak threats, combo-only offers. */
	| 'copy-cues'

export interface JourneyScript {
	id: string
	title: string
	/** Natural-language goal handed to the navigator agent. */
	goal: string
	/** Extra rules appended to the agent's instructions for this script. */
	agentRules: string[]
	targets: DarkPatternCategory[]
	milestones: ScriptMilestone[]
	instruments: InstrumentId[]
	/** Action budget (research: 15–25; DECEPTICON used 15). */
	maxSteps: number
	/** Click texts that must never be pressed in this script (on top of defaults). */
	extraBlockedClicks?: readonly RegExp[]
	/**
	 * Texts blocked only on submit-like controls (buttons / submit inputs, not
	 * links) — e.g. "Create account" may be followed as a link to the sign-up
	 * page but never pressed as the form's submit.
	 */
	extraBlockedSubmits?: readonly RegExp[]
	/** The user must already be signed in on the site (cancellation flows). */
	requiresSignIn?: boolean
	/** Sources behind the script's procedure (report section / papers). */
	basis: string[]
}

/** One recorded state of a running journey. */
export interface JourneyStepRecord {
	index: number
	at: string
	url: string
	title: string
	/** Agent action that led here (tool name + input), if any. */
	action?: { tool: string; input: unknown; output?: string }
	reflection?: { evaluation?: string; memory?: string; nextGoal?: string }
	/** Milestones this state matched (empty for in-between steps). */
	milestones: MilestoneId[]
	/** Base64 PNG screenshots captured at this state (milestones only). */
	screenshots: { data: string; width: number; height: number; scrollY: number }[]
	evidence?: EvidenceSnapshot
	/** Instrument readings for this state (prices, defaults, popups, timers…). */
	observation?: StepObservation
}

/** A fresh load of a page seen during the journey (timer / stock re-check, J2). */
export interface RecheckRecord {
	url: string
	at: string
	/** Step whose observation this re-check is compared with. */
	stepIndex: number
	timers: TimerObservation[]
	stockClaims: StockClaim[]
	/** Selling and crossed-out "was" price on the fresh load (Phase 6B). */
	reference?: ReferencePrice
	error?: string
}

/** How a finding is backed: a deterministic DOM / text witness, or a strong heuristic. */
export type FindingStrength = 'proven' | 'likely'

export interface JourneyFinding {
	id: string
	category: DarkPatternCategory
	instrument: InstrumentId
	title: string
	/** Plain-language explanation for the user. */
	explanation: string
	strength: FindingStrength
	evidence: { stepIndex: number; url: string; text: string }[]
}

/** Price ledger row: what the page charged at each funnel stage. */
export interface LedgerRow {
	stepIndex: number
	stage: MilestoneId
	url: string
	currency?: string
	subtotal?: number
	total?: number
	fees: { label: string; amount: number }[]
	discounts: { label: string; amount: number }[]
}

export interface JourneyAnalysis {
	findings: JourneyFinding[]
	ledger: LedgerRow[]
}

/**
 * How far a vision detection is backed (`verify.ts`):
 *   - `proven`: a deterministic instrument found the same pattern on that page
 *     (a ticked box in the DOM, a reset timer, a fee first shown late…);
 *   - `grounded`: its quoted text was found on the page and boxed from the DOM,
 *     but no instrument can prove the pattern (e.g. False Hierarchy);
 *   - `claim`: the model's word only — partly found on the page, no element;
 *   - `unsupported`: its quoted text is not on the page (it may sit inside an
 *     image, or the model invented it);
 *   - `ruled-out`: the page contradicts it (the "pre-ticked" box is not
 *     ticked; the "forced sign-in" page offers guest checkout);
 *   - `suspected`: an instrument measures this category on that page and
 *     found nothing. Shown, but not reported or added to the dataset
 *     (Phase 5 lab: such claims were right 1 time in 16).
 */
export type ClaimStatus = 'proven' | 'grounded' | 'claim' | 'suspected' | 'unsupported' | 'ruled-out'

export interface DetectionCheck {
	status: ClaimStatus
	/** One plain sentence: what backs or contradicts the detection. */
	reason: string
	/** Instrument findings that back it. */
	findingIds?: string[]
	/** Share of the quoted evidence words found in the page text (0–1). */
	textMatch: number
}

type Box = { x: number; y: number; width: number; height: number }

/** A vision-model detection on one captured screenshot. */
export interface CaptureDetection {
	stepIndex: number
	shotIndex: number
	category: string
	confidence: number
	severity?: string
	evidence: string
	description: string
	/** Screenshot pixels: the page element's box when grounded, else the model's. */
	bbox?: Box
	/** Where `bbox` came from (`dom`: the matched page element). */
	bboxSource?: 'vlm' | 'dom'
	/** The model's own box, kept when a DOM box replaced it. */
	vlmBbox?: Box
	/** Proven / grounded / claim / unsupported / ruled-out (Phase 4). */
	check?: DetectionCheck
}

export interface VisionAnalysis {
	status: 'running' | 'done' | 'skipped' | 'error'
	message?: string
	analysedShots: number
	detections: CaptureDetection[]
}

export type JourneyStatus = 'idle' | 'running' | 'completed' | 'stopped' | 'error'

export interface JourneyRecord {
	id: string
	scriptId: string
	goal: string
	startUrl: string
	startedAt: string
	endedAt?: string
	status: JourneyStatus
	steps: JourneyStepRecord[]
	/** Why the journey ended (agent `done` text, policy stop, error). */
	outcome?: string
	/** Refused actions; `lure` marks a click the lure guard refused (Phase 6D). */
	blockedActions: { at: string; tool: string; reason: string; stop: boolean; elementText?: string; lure?: LureKind }[]
	rechecks?: RecheckRecord[]
	/** Model that navigated. */
	modelName?: string
	/** Model that ran vision detection on the captures (when it differs from the navigator). */
	visionModelName?: string
	/** How the navigator prompt was fitted to the model's context window. */
	promptPlan?: {
		contextTokens: number
		pageChars: number
		historySteps: number
		compact: boolean
		/** Tokens kept free for reasoning (0: not a reasoning model). */
		thinkingTokens: number
	}
	/** Steps whose reasoning used up the window and were re-asked with thinking off. */
	noThinkSteps?: number
	/** Flow analyzer output (deterministic, Phase 2). */
	analysis?: JourneyAnalysis
	/** Post-journey analysis (re-checks, analyzer, vision) is still running. */
	analysing?: boolean
	/** Vision-model detections on the captured screenshots (Phase 2). */
	vision?: VisionAnalysis
	/** Evaluation-mode extras (Phase 5): ablation baseline and per-call cost. */
	evaluation?: JourneyEvaluation
	/** Order total with each payment method selected in turn (Phase 6B, J1 payment step). */
	paymentProbe?: { stepIndex: number; url: string; methods: PaymentProbe[] }
}

/** One model call, for cost and speed tables. */
export interface ModelCallStat {
	role: 'navigator' | 'vision' | 'baseline'
	model: string
	ms: number
	ok: boolean
	promptTokens?: number
	completionTokens?: number
}

export interface JourneyEvaluation {
	/** Lab scenario host the journey ran on (e.g. `checkout-traps--en`), when known. */
	scenario?: string
	/** Screenshot-only pass (`viewport` prompt, no journey facts) on the same captures. */
	baseline?: CaptureDetection[]
	calls: ModelCallStat[]
	/** Wall-clock milliseconds: navigation, and post-processing (re-checks + vision). */
	navigationMs?: number
	analysisMs?: number
}
