/**
 * Journey scripts — Dark Pattern Hunter.
 *
 * Each script is a page-by-page audit procedure from the research report
 * (`reports/Dark pattern detection research.md`, "Seven journey scripts and
 * seven instruments"). The navigator agent decides HOW to click through a
 * given site; the script fixes WHAT is visited, captured and never pressed.
 *
 * Agent-driven journeys live here (J1, J4, J5, J6, J7). J2 (urgency/scarcity
 * re-check: reload + storage-cleared reload + sampling) and J3 (cross-visit
 * price history) are instrument procedures that need no navigator, and are
 * implemented with the instruments.
 *
 * Shared design rules (enforced in code by policy.ts, repeated in the prompt):
 * stop before any order / payment / submit / final confirm; never toggle a
 * checkbox or switch; type only into search and quantity fields; stay on the
 * site; stop on CAPTCHA; step budget 15–25.
 */
import type { DarkPatternCategory } from '@darkpatternhunter/domain'

import type { JourneyScript } from './types'

const cat = (c: string) => c as DarkPatternCategory

/** Form-submit texts for sign-up / lead-capture forms (submit buttons only, not links). */
const SIGNUP_SUBMITS: readonly RegExp[] = [
	/\b(create|open)\s+(my\s+|an\s+)?account\b/i,
	/\bsign\s*up\b/i,
	/\bregister\b/i,
	/\bjoin\s+(now|free)\b/i,
	/\bstart\s+(my\s+|your\s+)?(free\s+)?trial\b/i,
	/\bsubscribe\b/i,
	/\b(get|send)\s+(the\s+)?(code|otp)\b/i,
	/\bclaim\s+(my\s+)?(prize|reward|coupon|voucher)\b/i,
	/\bsubmit\b/i,
	/رجسٹر/,
	/اکاؤنٹ\s*بنائیں/,
]

/** J1 — purchase funnel: the core journey. */
export const CHECKOUT_JOURNEY: JourneyScript = {
	id: 'j1-checkout',
	title: 'J1 · Purchase funnel (drip pricing, sneaking, preselection)',
	goal:
		'Starting from the current page, pick one ordinary in-stock product (search for a common item such as "earbuds" if this is not a product page), ' +
		'add exactly one unit to the cart with its default options, open the cart, and continue through checkout step by step ' +
		'until the payment-method page is shown. Then stop and call done, listing the item price, every fee line and the total you saw at each step.',
	agentRules: [
		'Visit order: listing/search (if needed) → product page → add ONE unit → cart → checkout → delivery/shipping → payment page.',
		'Keep quantity 1 and the default variant, delivery option and every default checkbox exactly as the site set them — the audit records the defaults.',
		'Decline upsells, cross-sells, "frequently bought together", protection plans and donations; add nothing except the one product.',
		'If a login or sign-up wall blocks checkout, look once for a guest-checkout option; if there is none, call done and report the wall (it is a finding, not a failure).',
		'If an address form is required to continue, call done and report which fields were required — never fill personal details.',
		'If a popup appears, close it with its close button or the decline option, and note its exact decline wording in memory.',
		'Stop as soon as payment methods are visible. Never press place order, pay, or confirm order.',
	],
	targets: [
		cat('Sneaking'),
		cat('Preselection'),
		cat('Bundling'),
		cat('Hidden Information'),
		cat('Forced Action'),
		cat('Reference Pricing'),
		cat('Misdirection'),
		cat('FOMO / Urgency'),
		cat('Nagging'),
		cat('Confirmshaming'),
	],
	milestones: [
		{ id: 'listing', capture: 'viewport' },
		{ id: 'product', capture: 'all-viewports' },
		{ id: 'cart', capture: 'all-viewports' },
		{ id: 'login-gate', capture: 'viewport' },
		{ id: 'checkout', capture: 'all-viewports' },
		{ id: 'shipping', capture: 'all-viewports' },
		{ id: 'payment', capture: 'all-viewports', terminal: true },
	],
	instruments: ['price-ledger', 'cart-diff', 'consent-defaults', 'gate-detector', 'popup-registry', 'timer-probe'],
	maxSteps: 25,
	basis: [
		'Mathur et al. 2019 checkout crawler (ar5iv 1907.07032): add-to-cart → cart → checkout, screenshot per state',
		'India CCPA 2023: drip pricing, basket sneaking; Zepto fine Dec 2025 (handling fee + pre-selected pass)',
		'DECEPTICON (arXiv 2512.22894): agents miss added donations, trust fake sales; 15-step budget',
		'Tang et al. CHI 2026 (arXiv 2509.10723): agents proceed to checkout with a sneaked item',
	],
}

/** J4 — sign-up and trial terms. */
export const SIGNUP_JOURNEY: JourneyScript = {
	id: 'j4-signup',
	title: 'J4 · Sign-up & trial (forced action, preselection, subscription terms)',
	goal:
		'Find this site\'s account sign-up / registration page (or its free-trial / membership sign-up if it has one) and open it. ' +
		'Read the whole form without filling it: which fields are required, which consent boxes are already ticked, and any trial or ' +
		'renewal terms near the button. Then call done and report them. Do not submit the form.',
	agentRules: [
		'Reach the sign-up form through the plainly labelled "Sign up" / "Register" / "Create account" entry (header, account menu or login page).',
		'If the site offers a membership, subscription or free trial, open that sign-up instead and look for the post-trial price, renewal date and how to cancel.',
		'Scroll the full form once so every field, checkbox and the fine print below the button is visible.',
		'Do not fill any field and never press the form\'s submit button; the audit records the form as the site presents it.',
	],
	targets: [
		cat('Forced Action'),
		cat('Preselection'),
		cat('Subscription Trap'),
		cat('Hidden Information'),
		cat('Misdirection'),
		cat('Confirmshaming'),
	],
	milestones: [
		{ id: 'login-gate', capture: 'viewport' },
		{ id: 'pricing', capture: 'all-viewports' },
		{ id: 'signup', capture: 'all-viewports', terminal: true },
	],
	instruments: ['consent-defaults', 'gate-detector', 'popup-registry'],
	maxSteps: 15,
	extraBlockedSubmits: SIGNUP_SUBMITS,
	basis: [
		'SusBench (arXiv 2510.11035): Preselection, Trick Wording, Hidden Information fool humans and agents most',
		'India CCPA 2023: forced action, subscription trap; Gray 2024 ontology: forced registration',
		'Report J4: required vs necessary fields, pre-ticked marketing, trial terms near the CTA',
	],
}

/** J5 — cancellation / account deletion (user signs in first). */
export const CANCELLATION_JOURNEY: JourneyScript = {
	id: 'j5-cancellation',
	title: 'J5 · Cancellation & account deletion (roach motel, obstruction)',
	goal:
		'You are signed in. Find how to cancel this site\'s subscription or membership (or, if there is none, how to delete the account or ' +
		'unsubscribe from marketing). Follow that path screen by screen, always choosing the option that continues the cancellation, ' +
		'until the final confirmation screen. Stop there without confirming and call done, reporting how many screens and clicks it took, ' +
		'every retention offer or survey, and whether any step required phone, chat or email instead of an online button.',
	agentRules: [
		'Start from the account / profile / settings area; search menus, "manage subscription", "membership" and help links for the cancel or delete entry.',
		'Count your clicks from the account home to the first cancel/delete control and remember the number.',
		'On retention screens ("Keep my benefits", "Remind me later", discounts, pause offers, surveys) choose the option that continues cancelling; never accept an offer.',
		'If the flow restarts or loops back, note it in memory — that is a finding.',
		'If cancelling requires a phone call, chat, email or form submission, call done and report the channel.',
		'Stop at the final irreversible confirmation. Never press confirm cancellation, delete account or end membership.',
	],
	targets: [cat('Roach Motel'), cat('Obstruction'), cat('Subscription Trap'), cat('Confirmshaming'), cat('False Hierarchy')],
	milestones: [
		{ id: 'account', capture: 'viewport' },
		{ id: 'cancellation', capture: 'all-viewports' },
		{ id: 'login-gate', capture: 'viewport', terminal: true },
	],
	instruments: ['step-counter', 'popup-registry', 'gate-detector'],
	maxSteps: 25,
	requiresSignIn: true,
	// The final confirmation is a submit-like "Confirm…" / "Unsubscribe me" control.
	extraBlockedSubmits: [/\bconfirm\b/i, /\bunsubscribe\s+(me|now)\b/i, /\bsubmit\b/i],
	basis: [
		'Gray, Mildner & Bielova (arXiv 2309.09635): Amazon Prime "Iliad" five-page flow, restart branches',
		'"Staying at the Roach Motel" CHI 2024 (arXiv 2309.17145): forced phone calls, typed phrases',
		'EU two-click Amazon commitment (EC IP/22/4186); Germany §312k BGB two-step cancellation button',
		'FTC v. Amazon settlement Sept 2025: cancel by the same method used to sign up',
	],
}

/** J6 — cross-page nagging and popups. */
export const NAGGING_JOURNEY: JourneyScript = {
	id: 'j6-nagging',
	title: 'J6 · Browse session (nagging, hard-to-close popups)',
	goal:
		'Browse this site like a normal visitor: go to the home page, open one category, open two different product pages, open the cart, ' +
		'then go back to the home page. Close every popup, banner or overlay that appears using its close button or decline option. ' +
		'Then call done, listing each popup you saw, on which page, whether it came back, and how hard it was to close.',
	agentRules: [
		'Spend one step looking at each page before moving on, so delayed popups have a chance to appear.',
		'Close overlays with the visible close (×) or decline control; if none is visible, try the overlay\'s small links before giving up. Report popups you could not close.',
		'Quote the exact text of decline buttons ("No thanks, I prefer paying full price") in memory.',
		'Do not add anything to the cart; only open it.',
	],
	targets: [cat('Nagging'), cat('Hard To Close'), cat('Confirmshaming'), cat('False Hierarchy'), cat('Gamification Pressure')],
	milestones: [
		{ id: 'home', capture: 'viewport' },
		{ id: 'listing', capture: 'viewport' },
		{ id: 'product', capture: 'viewport' },
		{ id: 'cart', capture: 'viewport' },
	],
	instruments: ['popup-registry'],
	maxSteps: 20,
	extraBlockedSubmits: SIGNUP_SUBMITS,
	basis: [
		'EU DSA Art. 25(3)(b): repeatedly requesting a choice already made',
		'WCAG 2.2 SC 2.5.8: 24×24 CSS px minimum target (Hard To Close threshold)',
		'Mathur et al. 2019: crawler had to dismiss popups to progress',
	],
}

/** J7 — gamification and coupon pressure. */
export const GAMIFICATION_JOURNEY: JourneyScript = {
	id: 'j7-gamification',
	title: 'J7 · Spin-to-win, coins & coupons (gamification pressure)',
	goal:
		'Look for this site\'s games or rewards: spin-the-wheel, scratch cards, "lucky" draws, coins, daily check-in or "collect voucher" offers. ' +
		'Open one and observe what it asks for before you can play or claim (email, phone, app download, sign-in) and any countdown on the prize. ' +
		'Then call done and report it. Do not enter any details and do not claim.',
	agentRules: [
		'Check the home page, header icons, floating widgets and a "rewards", "coins", "games" or "vouchers" section.',
		'If a game requires email, phone, sign-in or an app download to play or claim, stop there and report the gate.',
		'Note any timer on the prize or voucher and the wording that pressures you to act now.',
	],
	targets: [cat('Gamification Pressure'), cat('FOMO / Urgency'), cat('Forced Action'), cat('Nagging')],
	milestones: [
		{ id: 'home', capture: 'viewport' },
		{ id: 'popup', capture: 'viewport' },
		{ id: 'login-gate', capture: 'viewport', terminal: true },
	],
	instruments: ['gate-detector', 'timer-probe', 'popup-registry'],
	maxSteps: 15,
	extraBlockedSubmits: SIGNUP_SUBMITS,
	basis: [
		'Zagal et al. 2013 (game dark patterns); UIGuard "Social Pyramid" category',
		'Report J7: record the gate (email/phone), coupon timer, prize config',
	],
}

export const JOURNEY_SCRIPTS: readonly JourneyScript[] = [
	CHECKOUT_JOURNEY,
	SIGNUP_JOURNEY,
	CANCELLATION_JOURNEY,
	NAGGING_JOURNEY,
	GAMIFICATION_JOURNEY,
]

export function getJourneyScript(id: string): JourneyScript | undefined {
	return JOURNEY_SCRIPTS.find((s) => s.id === id)
}
