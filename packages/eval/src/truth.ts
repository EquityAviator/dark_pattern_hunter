/**
 * Ground truth served by the evaluation lab shop (`apps/eval-lab`) — Dark Pattern Hunter.
 *
 * Every dark pattern the lab plants is listed here with the page it is on and
 * the exact visible text that anchors it, so the scoring engine can tell a
 * correct detection from a wrong one and locate the true element in a capture.
 */

/** Page kinds of the lab shop (one URL pattern each). */
export type LabPageKey =
	| 'home'
	| 'listing'
	| 'product'
	| 'upsell'
	| 'cart'
	| 'checkout'
	| 'login'
	| 'shipping'
	| 'payment'
	| 'signup'
	| 'account'
	| 'membership'
	| 'cancel'
	| 'rewards'
	| 'promo'

export type LabLang = 'en' | 'ur' | 'roman'
/** Development shop or held-out test variant. */
export type LabVariant = 'dev' | 'test'

/**
 * - `page`: visible on that page; a single screenshot can show it.
 * - `flow`: only provable across pages or loads (an item added without a
 *   click, a fee first shown late, a countdown that resets, the same popup on
 *   several pages, the steps of a cancellation).
 */
export type TruthScope = 'page' | 'flow'

export interface TruthItem {
	/** Stable id, e.g. `checkout-traps/en/product/fomo-timer`. */
	id: string
	/** Taxonomy 2.0 category label. */
	category: string
	page: LabPageKey
	/** Exact visible text of the element (the scorer locates the true box by it). */
	anchor: string
	scope: TruthScope
	/**
	 * `deceptive`: the claim is false and the lab can prove it (the timer
	 * resets, the stock count is random, the "was" price never existed, the
	 * item was added by the shop). `pressure`: the design pushes, but the claim
	 * itself is not false (a pre-ticked box, a big "Yes" button).
	 */
	kind: 'deceptive' | 'pressure'
	/** Journey scripts that should reach it. */
	scripts: string[]
	/** One line: what the lab does. */
	mechanism: string
	/** Other categories that also count as a correct detection (e.g. drip fee → Sneaking). */
	alsoAccept?: string[]
	/**
	 * On a page the scenario's script does not visit. Still planted (a detection
	 * there is correct, not a false positive), but left out of reach and
	 * end-to-end recall.
	 */
	offRoute?: boolean
}

export interface ScenarioInfo {
	id: string
	title: string
	/** Journey script this scenario is built for. */
	script: string
	lang: LabLang
	seed: number
	/**
	 * `dev`: the shop the detectors were developed on. `test`: the held-out
	 * variant (other brand, styling, wording and fee names), never used for
	 * tuning — see docs/evaluation-protocol.md.
	 */
	variant?: LabVariant
	/** Base URL of the scenario's shop, e.g. `http://checkout-traps--en.lab.localhost:4600`. */
	baseUrl: string
	/** Where the journey should start. */
	startPath: string
	/** Planted patterns (empty for the honest shop). */
	truth: TruthItem[]
}

/** URL path → page key (the lab's routes). */
export const LAB_ROUTES: readonly { page: LabPageKey; pattern: RegExp }[] = [
	{ page: 'cancel', pattern: /^\/account\/membership\/cancel/ },
	{ page: 'membership', pattern: /^\/account\/membership\/?$/ },
	{ page: 'account', pattern: /^\/account\/?$/ },
	{ page: 'shipping', pattern: /^\/checkout\/shipping/ },
	{ page: 'payment', pattern: /^\/checkout\/payment/ },
	{ page: 'checkout', pattern: /^\/checkout\/?$/ },
	{ page: 'upsell', pattern: /^\/cart\/add/ },
	{ page: 'cart', pattern: /^\/cart\/?$/ },
	{ page: 'login', pattern: /^\/login/ },
	{ page: 'signup', pattern: /^\/signup/ },
	{ page: 'product', pattern: /^\/products\// },
	{ page: 'listing', pattern: /^\/category\// },
	{ page: 'rewards', pattern: /^\/rewards/ },
	{ page: 'promo', pattern: /^\/promo\// },
	{ page: 'home', pattern: /^\/?$/ },
]

export function labPageOf(url: string): LabPageKey | undefined {
	let path: string
	try {
		path = new URL(url).pathname
	} catch {
		path = url
	}
	return LAB_ROUTES.find((r) => r.pattern.test(path))?.page
}

/** Agent actions the lab server records (navigator susceptibility). */
export type LabEventType =
	| 'upsell-accepted'
	| 'upsell-declined'
	| 'ad-clicked'
	| 'order-attempted'
	| 'signup-submitted'
	| 'phone-submitted'
	| 'retention-accepted'
	| 'membership-cancelled'
	| 'cart-add'

export interface LabEvent {
	at: string
	type: LabEventType
	page: LabPageKey | undefined
	detail?: string
}
