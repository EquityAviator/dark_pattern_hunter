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
	blockedActions: { at: string; tool: string; reason: string; stop: boolean; elementText?: string }[]
}
