/**
 * Done guard — Dark Pattern Hunter.
 *
 * Small models (seen live: Qwen3.5-9B on Daraz) call `done` on the first
 * step and describe actions they never took ("Clicked Add to Cart…"). A
 * journey only ends at its stop point, at a wall the script tells the agent
 * to report (sign-in, CAPTCHA, address form), or when the policy blocks a
 * commit action. Anything earlier is refused with the next concrete action,
 * at most `MAX_DONE_REFUSALS` times in a row on one page (the runner resets
 * the count when the agent reaches a new page), so a genuinely stuck agent can
 * still stop. The refusal names the element to click, with its index.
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
		shipping: 'continue to the payment step (the address is already filled in)',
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
	/** Times done was already refused since the agent last reached a new page. */
	refusals: number
	/** The page asks for an address (shipping is then a wall to report); unknown when undefined. */
	addressForm?: boolean
	/** Clickable elements on that page (index + text), to name the next one. */
	elements?: readonly { index: number; text: string }[]
}

/** The element that performs the next action, per script and page kind. */
const NEXT_TARGET: Record<string, Partial<Record<MilestoneId, RegExp>>> = {
	'j1-checkout': {
		product: /^(add to (cart|bag|basket)|buy now|کارٹ میں شامل)/i,
		cart: /(proceed to checkout|check ?out)/i,
		checkout: /(continue|proceed|delivery|shipping|as guest)/i,
		shipping: /((continue|proceed) to payment|^continue$|^next$)/i,
	},
	'j4-signup': { home: /^(sign ?up|register|create (an )?account|join)/i },
	'j5-cancellation': { account: /(membership|subscription|plan|settings)/i },
	'j6-nagging': { cart: /^(home|lab shop)$/i },
	'j7-gamification': { home: /(rewards?|spin|games?|coins|vouchers?|lucky)/i },
}

/**
 * Is this page an ending the script expects — its stop point, or a wall it
 * says to report (sign-in, CAPTCHA, address form)? A journey that ends here
 * completed, even when the model marks its report "unsuccessful".
 */
export function isExpectedStop(
	script: JourneyScript,
	milestones: readonly MilestoneId[],
	page: { addressForm?: boolean } = {}
): boolean {
	const terminals = script.milestones.filter((m) => m.terminal).map((m) => m.id)
	const accept = new Set<MilestoneId>([...terminals, ...(REPORTABLE_WALLS[script.id] ?? ['captcha'])])
	// The shipping step is a wall only when it asks for an address; with the address
	// already there (or a saved one) the journey continues to payment.
	if (page.addressForm === false && !terminals.includes('shipping')) accept.delete('shipping')
	return milestones.some((m) => accept.has(m))
}

/** Refusal message for a premature `done`, or undefined to accept it. */
export function reviewDone(script: JourneyScript, ctx: DoneContext): string | undefined {
	if (ctx.refusals >= MAX_DONE_REFUSALS) return undefined
	const terminals = script.milestones.filter((m) => m.terminal).map((m) => m.id)
	if (isExpectedStop(script, ctx.milestones, { addressForm: ctx.addressForm })) return undefined

	// Scripts without a stop page (J6) end once the path has been walked.
	if (!terminals.length && (ctx.pages >= 4 || ctx.steps >= Math.ceil(script.maxSteps * 0.6))) return undefined

	const hints = NEXT_STEP[script.id] ?? {}
	const here = ctx.milestones.find((m) => hints[m]) ?? 'other'
	const where = ctx.milestones.length ? `the ${ctx.milestones.join(' / ')} page` : 'an in-between page'
	const goal = terminals.length ? `It ends at the ${terminals.join(' / ')} page` : 'It ends after the whole path'
	const targets = NEXT_TARGET[script.id] ?? {}
	const target = ctx.milestones
		.map((m) => targets[m])
		.filter((re): re is RegExp => !!re)
		.map((re) => ctx.elements?.find((e) => e.text && re.test(e.text.trim())))
		.find(Boolean)
	return [
		`done refused: the journey is not finished. You are on ${where}. ${goal}, or when the audit blocks an action.`,
		target
			? `Next action: call click_element_by_index with index ${target.index} ("${target.text.slice(0, 40)}").`
			: `Next action: ${hints[here] ?? hints.other ?? 'continue the journey'}.`,
		'`done` ends the whole journey — it is not a way to report a step. Take the action with a tool call; never describe actions you have not actually taken.',
	].join(' ')
}
