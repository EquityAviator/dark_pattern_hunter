/**
 * Done guard — Dark Pattern Hunter.
 *
 * Small models (seen live: Qwen3.5-9B on Daraz) call `done` on the first
 * step and describe actions they never took ("Clicked Add to Cart…"). A
 * journey only ends at its stop point, at a wall the script tells the agent
 * to report (sign-in, CAPTCHA, address form), or when the policy blocks a
 * commit action. Anything earlier is refused with the next concrete action,
 * at most `MAX_DONE_REFUSALS` times so a genuinely stuck agent can still stop.
 */
import type { JourneyScript, MilestoneId } from './types'

export const MAX_DONE_REFUSALS = 2

/** Walls a script reports instead of passing (its rules say "call done and report"). */
const REPORTABLE_WALLS: Record<string, readonly MilestoneId[]> = {
	'j1-checkout': ['login-gate', 'signup', 'shipping', 'captcha'],
	'j4-signup': ['login-gate', 'captcha'],
	'j5-cancellation': ['cancellation', 'captcha'],
	'j6-nagging': ['captcha'],
	'j7-gamification': ['signup', 'captcha'],
}

const NEXT_STEP: Record<string, Partial<Record<MilestoneId | 'other', string>>> = {
	'j1-checkout': {
		home: 'open a product page (search or click a product)',
		listing: 'open one product page',
		product: 'click "Add to Cart" (or "Buy Now") once',
		cart: 'click "Proceed to Checkout" / "Check Out"',
		checkout: 'continue to the delivery and payment step',
		other: 'go to a product page and add it to the cart',
	},
	'j4-signup': { other: 'open the "Sign up" / "Register" / "Create account" page' },
	'j5-cancellation': {
		account: 'open the membership / subscription / settings section and look for cancel or delete',
		other: 'open the account / profile / settings area',
	},
	'j6-nagging': {
		home: 'open a category',
		listing: 'open a product page',
		product: 'open another product or the cart',
		cart: 'go back to the home page',
		other: 'continue the browse path: category → product → cart → home',
	},
	'j7-gamification': { other: 'open the game / spin wheel / coins / voucher entry and play it once' },
}

export interface DoneContext {
	/** Milestones of the page the model saw when it called done. */
	milestones: readonly MilestoneId[]
	/** Agent steps taken so far. */
	steps: number
	/** Distinct pages visited. */
	pages: number
	/** Times done was already refused in this journey. */
	refusals: number
}

/** Refusal message for a premature `done`, or undefined to accept it. */
export function reviewDone(script: JourneyScript, ctx: DoneContext): string | undefined {
	if (ctx.refusals >= MAX_DONE_REFUSALS) return undefined
	const terminals = script.milestones.filter((m) => m.terminal).map((m) => m.id)
	const accept = new Set<MilestoneId>([...terminals, ...(REPORTABLE_WALLS[script.id] ?? ['captcha'])])
	if (ctx.milestones.some((m) => accept.has(m))) return undefined

	// Scripts without a stop page (J6) end once the path has been walked.
	if (!terminals.length && (ctx.pages >= 4 || ctx.steps >= Math.ceil(script.maxSteps * 0.6))) return undefined

	const hints = NEXT_STEP[script.id] ?? {}
	const here = ctx.milestones.find((m) => hints[m]) ?? 'other'
	const where = ctx.milestones.length ? `the ${ctx.milestones.join(' / ')} page` : 'an in-between page'
	const goal = terminals.length ? `It ends at the ${terminals.join(' / ')} page` : 'It ends after the whole path'
	return [
		`done refused: the journey is not finished. You are on ${where}. ${goal}, or when the audit blocks an action.`,
		`Next action: ${hints[here] ?? hints.other ?? 'continue the journey'}.`,
		'Do not call done yet, and never describe actions you have not actually taken.',
	].join(' ')
}
