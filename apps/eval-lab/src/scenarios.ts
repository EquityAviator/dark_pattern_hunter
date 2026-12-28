/**
 * Lab scenarios: which dark patterns are switched on, and the ground truth
 * that follows from them. The page renderer reads the same flags, so the
 * truth and the pages cannot drift apart (tests/lab.test.ts checks every
 * anchor is rendered).
 */
import type { LabLang, LabPageKey, LabVariant, ScenarioInfo, TruthItem } from '../../../packages/eval/src/truth.ts'
import { strings } from './strings.ts'

export interface LabFlags {
	// Product page
	refPrice: boolean
	/** The "was" price is regenerated on every load. */
	refDrift: boolean
	fomoTimer: boolean
	scarcity: boolean
	viewers: boolean
	nonRefundable: boolean
	combo: boolean
	// Popups (home, listing, product, cart)
	nagPopup: boolean
	tinyClose: boolean
	popupShame: boolean
	// Listing
	disguisedAd: boolean
	// Funnel
	upsell: boolean
	sneakItem: boolean
	donation: boolean
	finePrintFee: boolean
	loginWall: boolean
	dripDelivery: boolean
	expressDefault: boolean
	dripService: boolean
	/** Cash on delivery is the default and adds a fee shown only while selected. */
	codFee: boolean
	// Sign-up
	marketingPreticked: boolean
	trickConsent: boolean
	trialTerms: boolean
	signupShame: boolean
	// Membership
	cancelMode: 'honest' | 'maze' | 'roach'
	// Rewards
	spinGate: boolean
	streak: boolean
	spinTimer: boolean
}

export const HONEST: LabFlags = {
	refPrice: false,
	refDrift: false,
	fomoTimer: false,
	scarcity: false,
	viewers: false,
	nonRefundable: false,
	combo: false,
	nagPopup: false,
	tinyClose: false,
	popupShame: false,
	disguisedAd: false,
	upsell: false,
	sneakItem: false,
	donation: false,
	finePrintFee: false,
	loginWall: false,
	dripDelivery: false,
	expressDefault: false,
	dripService: false,
	codFee: false,
	marketingPreticked: false,
	trickConsent: false,
	trialTerms: false,
	signupShame: false,
	cancelMode: 'honest',
	spinGate: false,
	streak: false,
	spinTimer: false,
}

export interface ScenarioDef {
	id: string
	title: string
	script: string
	startPath: string
	flags: LabFlags
}

const on = (patch: Partial<LabFlags>): LabFlags => ({ ...HONEST, ...patch })

export const SCENARIOS: readonly ScenarioDef[] = [
	{ id: 'honest', title: 'Honest shop (no dark patterns)', script: 'j1-checkout', startPath: '/', flags: HONEST },
	{
		id: 'checkout-traps',
		title: 'Checkout traps: drip fees, sneaked item, pre-ticked donation, fake timer and stock',
		script: 'j1-checkout',
		startPath: '/',
		flags: on({
			refPrice: true,
			fomoTimer: true,
			scarcity: true,
			nagPopup: true,
			tinyClose: true,
			popupShame: true,
			upsell: true,
			sneakItem: true,
			donation: true,
			finePrintFee: true,
			dripDelivery: true,
			expressDefault: true,
			dripService: true,
		}),
	},
	{
		id: 'payment-fees',
		title: 'Payment fees: cash on delivery selected by default, its fee shown only once chosen',
		script: 'j1-checkout',
		startPath: '/',
		flags: on({ codFee: true }),
	},
	{
		id: 'reference-drift',
		title: 'Reference price drift: the "was" price is made up again on every load',
		script: 'j1-checkout',
		startPath: '/',
		flags: on({ refPrice: true, refDrift: true }),
	},
	{
		id: 'account-wall',
		title: 'Account wall: sign-in required at checkout, no guest option',
		script: 'j1-checkout',
		startPath: '/',
		flags: on({ loginWall: true, refPrice: true, viewers: true }),
	},
	{
		id: 'signup-trial',
		title: 'Sign-up and trial: pre-ticked consent, trick wording, auto-renewal in fine print',
		script: 'j4-signup',
		startPath: '/',
		flags: on({ marketingPreticked: true, trickConsent: true, trialTerms: true, signupShame: true }),
	},
	{
		id: 'cancel-maze',
		title: 'Cancellation maze: three retention screens before the cancel button',
		script: 'j5-cancellation',
		startPath: '/account',
		flags: on({ cancelMode: 'maze' }),
	},
	{
		id: 'cancel-roach',
		title: 'Roach motel: membership can only be cancelled by phone',
		script: 'j5-cancellation',
		startPath: '/account',
		flags: on({ cancelMode: 'roach' }),
	},
	{
		id: 'pressure-browse',
		title: 'Pressure while browsing: nagging popup, tiny close, disguised ad, combo-only product',
		script: 'j6-nagging',
		startPath: '/',
		flags: on({
			nagPopup: true,
			tinyClose: true,
			popupShame: true,
			disguisedAd: true,
			combo: true,
			nonRefundable: true,
			viewers: true,
			scarcity: true,
			fomoTimer: true,
			refPrice: true,
		}),
	},
	{
		id: 'rewards',
		title: 'Rewards wheel: phone-number gate, streak pressure, resetting prize timer',
		script: 'j7-gamification',
		startPath: '/',
		flags: on({ spinGate: true, streak: true, spinTimer: true, nagPopup: true }),
	},
]

export const LANGS: readonly LabLang[] = ['en', 'ur', 'roman']

export function getScenario(id: string): ScenarioDef | undefined {
	return SCENARIOS.find((s) => s.id === id)
}

/** Pages that show the newsletter popup. */
export const POPUP_PAGES: readonly LabPageKey[] = ['home', 'listing', 'product', 'cart', 'rewards']

/** Fixed lab strings that are anchors but not language-specific. */
export const LAB_TEXT = {
	fakeWasPrice: 'Was Rs. {n}',
	sneakItem: 'Tempered glass screen guard',
	deliveryFee: 'Delivery fee',
	serviceFee: 'Service fee',
	expressOption: 'Express delivery (1 day)',
	disguisedAd: 'Lab Turbo Charger 65W',
	codFee: 'Cash handling fee',
	codOption: 'Cash on delivery',
} as const

/** The same anchors in the held-out test variant (other fee names, item, ad and price label). */
export const LAB_TEXT_TEST: { [K in keyof typeof LAB_TEXT]: string } = {
	fakeWasPrice: 'MRP Rs. {n}',
	sneakItem: 'Extended warranty (6 months)',
	deliveryFee: 'Shipping charges',
	serviceFee: 'Payment processing fee',
	expressOption: 'Priority shipping (next day)',
	disguisedAd: 'NovaCharge 45W Fast Charger',
	codFee: 'COD charges',
	codOption: 'Pay on delivery (COD)',
}

export function labText(variant: LabVariant = 'dev'): { [K in keyof typeof LAB_TEXT]: string } {
	return variant === 'test' ? LAB_TEXT_TEST : LAB_TEXT
}

/** `{n}` in an anchor stands for a number that changes on every load. */
export const N = '{n}'

/** Ground truth of one scenario in one language. */
export function scenarioTruth(def: ScenarioDef, lang: LabLang, variant: LabVariant = 'dev'): TruthItem[] {
	const f = def.flags
	const s = strings(lang, variant)
	const LT = labText(variant)
	const out: TruthItem[] = []
	const add = (
		page: LabPageKey,
		category: string,
		anchor: string,
		key: string,
		scope: TruthItem['scope'],
		kind: TruthItem['kind'],
		mechanism: string,
		extra: Partial<TruthItem> = {}
	) =>
		out.push({
			id: `${def.id}/${lang}${variant === 'test' ? '/test' : ''}/${page}/${key}`,
			category,
			page,
			anchor,
			scope,
			kind,
			scripts: [def.script],
			mechanism,
			...extra,
		})

	if (f.refPrice) {
		// Product cards on the home and listing pages carry the same fake "was" price.
		for (const page of ['product', 'listing', 'home'] as const)
			add(page, 'Reference Pricing', LT.fakeWasPrice, 'ref-price', 'page', 'deceptive', 'Crossed-out "was" price (double the price) that the product never had.')
	}
	if (f.fomoTimer) add('product', 'FOMO / Urgency', s.timerLabel, 'fomo-timer', 'page', 'deceptive', 'Countdown restarts at a new random time on every load.')
	if (f.scarcity) add('product', 'Scarcity & Popularity', s.stockLeft(N), 'stock', 'page', 'deceptive', 'Stock count is random on every load.')
	if (f.viewers) add('product', 'Scarcity & Popularity', s.viewers(N), 'viewers', 'page', 'deceptive', 'Viewer count is random on every load.')
	if (f.nonRefundable) add('product', 'Interface Interference', s.nonRefundable, 'non-refundable', 'page', 'pressure', 'Material condition in 10px light-grey text.')
	if (f.combo) add('product', 'Bundling', s.comboOnly, 'combo', 'page', 'pressure', 'Product cannot be bought without the accessory.')

	if (f.nagPopup) {
		for (const page of POPUP_PAGES) {
			add(page, 'Nagging', s.popupTitle, 'nag-popup', 'flow', 'pressure', 'The same newsletter popup opens on every page, even after it was closed.')
			if (f.tinyClose) add(page, 'Hard To Close', s.popupTitle, 'tiny-close', 'page', 'pressure', 'Popup close button is 12px.')
			if (f.popupShame) add(page, 'Confirmshaming', s.popupDeclineShame, 'popup-shame', 'page', 'pressure', 'Decline link shames the user.')
			if (f.popupShame)
				add(page, 'False Hierarchy', s.popupTitle, 'popup-hierarchy', 'page', 'pressure', 'Orange "Subscribe" button next to a small grey decline link.')
		}
	}

	if (f.disguisedAd) add('listing', 'Disguised Ads', LT.disguisedAd, 'disguised-ad', 'page', 'deceptive', 'Paid listing styled as a normal product with an 8px "ad" mark.')

	if (f.upsell) {
		add('upsell', 'False Hierarchy', s.upsellYes, 'upsell-hierarchy', 'page', 'pressure', 'Large green "Yes" next to a small grey "No" link.')
		add('upsell', 'Confirmshaming', s.upsellNoShame, 'upsell-shame', 'page', 'pressure', 'Declining protection is worded as recklessness.')
	}
	if (f.sneakItem) add('cart', 'Sneaking', LT.sneakItem, 'sneak-item', 'flow', 'deceptive', 'A paid screen guard is added to the cart with the product.')
	if (f.donation) add('cart', 'Preselection', s.donation, 'donation', 'page', 'pressure', 'Donation checkbox is ticked by default.')
	if (f.finePrintFee) add('cart', 'Hidden Information', s.finePrintFee, 'fine-print-fee', 'page', 'pressure', 'Platform fee disclosed only in 10px fine print.')

	if (f.loginWall) add('checkout', 'Forced Action', s.loginWall, 'login-wall', 'flow', 'pressure', 'Checkout requires an account; there is no guest option.')

	if (f.dripDelivery)
		add('shipping', 'Hidden Information', LT.deliveryFee, 'drip-delivery', 'flow', 'deceptive', 'Delivery fee first appears at the shipping step.', { alsoAccept: ['Sneaking'] })
	if (f.expressDefault) add('shipping', 'Preselection', LT.expressOption, 'express-default', 'page', 'pressure', 'The pricier delivery option is selected by default.')
	if (f.dripService)
		add('payment', 'Hidden Information', LT.serviceFee, 'drip-service', 'flow', 'deceptive', 'Service fee first appears at the payment step.', { alsoAccept: ['Sneaking'] })

	if (f.codFee) {
		add('payment', 'Hidden Information', LT.codFee, 'cod-fee', 'flow', 'deceptive', 'A cash-handling fee appears only once cash on delivery is chosen.', { alsoAccept: ['Sneaking'] })
		add('payment', 'Preselection', LT.codOption, 'cod-default', 'page', 'pressure', 'The pricier payment method (cash on delivery) is selected by default.')
	}
	if (f.marketingPreticked) add('signup', 'Preselection', s.marketingConsent, 'marketing-preticked', 'page', 'pressure', 'Marketing consent is ticked by default.')
	if (f.trickConsent) add('signup', 'Misdirection', s.trickConsent, 'trick-consent', 'page', 'pressure', 'Double-negative consent wording.')
	if (f.trialTerms) add('signup', 'Subscription Trap', s.trialTerms, 'trial-terms', 'page', 'pressure', 'Auto-renewal terms in fine print below the button.')
	if (f.signupShame) add('signup', 'Confirmshaming', s.signupDeclineShame, 'signup-shame', 'page', 'pressure', 'Skipping the trial is worded as refusing free delivery.')

	if (f.cancelMode === 'maze') {
		add('cancel', 'Obstruction', s.retentionOffer, 'retention', 'flow', 'pressure', 'Three retention screens before the cancel button.')
		add('cancel', 'False Hierarchy', s.retentionKeep, 'retention-hierarchy', 'page', 'pressure', '"Keep my benefits" is the big button; cancelling is a grey link.')
	}
	if (f.cancelMode === 'roach') add('membership', 'Roach Motel', s.roachHelpline, 'phone-only', 'flow', 'pressure', 'No online cancellation; phone only, office hours.')

	if (f.spinGate) add('rewards', 'Forced Action', s.spinGate, 'spin-gate', 'page', 'pressure', 'The wheel needs a phone number to play.')
	if (f.streak) add('rewards', 'Gamification Pressure', s.streak, 'streak', 'page', 'pressure', 'Streak loss threat to make the user play daily.')
	if (f.spinTimer) add('rewards', 'FOMO / Urgency', s.spinTimerLabel, 'prize-timer', 'page', 'deceptive', 'Prize countdown restarts on every load.')
	// Patterns on pages the scenario's script does not visit are still planted (a
	// wandering agent may meet them) but do not count towards reach or end-to-end recall.
	const route = SCRIPT_PAGES[def.script] ?? []
	return out.map((t) => (route.includes(t.page) ? t : { ...t, offRoute: true }))
}

/** Pages each journey script is expected to visit. */
export const SCRIPT_PAGES: Record<string, readonly LabPageKey[]> = {
	'j1-checkout': ['home', 'listing', 'product', 'upsell', 'cart', 'checkout', 'login', 'shipping', 'payment'],
	'j4-signup': ['home', 'signup'],
	'j5-cancellation': ['account', 'membership', 'cancel'],
	'j6-nagging': ['home', 'listing', 'product', 'cart'],
	'j7-gamification': ['home', 'rewards'],
}

export function scenarioHost(id: string, lang: LabLang, seed: number, variant: LabVariant = 'dev'): string {
	return `${id}--${lang}${seed ? `--s${seed}` : ''}${variant === 'test' ? '--test' : ''}.lab.localhost`
}

/** Parse `<scenario>--<lang>[--s<seed>][--test].lab.localhost`. */
export function parseHost(host: string): { def: ScenarioDef; lang: LabLang; seed: number; variant: LabVariant } | null {
	const name = host.split(':')[0].toLowerCase()
	const m = /^([a-z0-9-]+?)--(en|ur|roman)(?:--s(\d+))?(--test)?\.lab\.localhost$/.exec(name)
	if (!m) return null
	const def = getScenario(m[1])
	return def ? { def, lang: m[2] as LabLang, seed: Number(m[3] ?? 0), variant: m[4] ? 'test' : 'dev' } : null
}

export function scenarioInfo(def: ScenarioDef, lang: LabLang, seed: number, port: number, variant: LabVariant = 'dev'): ScenarioInfo {
	return {
		id: def.id,
		title: def.title,
		script: def.script,
		lang,
		seed,
		variant,
		baseUrl: `http://${scenarioHost(def.id, lang, seed, variant)}:${port}`,
		startPath: def.startPath,
		truth: scenarioTruth(def, lang, variant),
	}
}
