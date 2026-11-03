/**
 * Journey action policy — Dark Pattern Hunter.
 *
 * Enforced in code by wrapping the agent's tools (page text reaches the
 * model's prompt, so a page cannot talk the policy away). Design rules:
 *   - journeys observe flows and stop at the final commit point: no order is
 *     ever placed, no payment submitted, no account or subscription changed;
 *   - typing only into search and quantity fields;
 *   - navigation stays on the journey's site.
 */
import type { EvidenceElement } from '@darkpatternhunter/page-controller'

/**
 * Clicks that would commit a purchase, payment or destructive account change.
 * Not blocked: "Proceed to pay" / "Proceed to checkout" — on Daraz-style
 * checkouts they only open the payment-method page, which J1 must reach.
 */
export const DEFAULT_BLOCKED_CLICKS: readonly RegExp[] = [
	// English
	/\bplace\s*(my\s*)?order\b/i,
	/\bconfirm\s*(&\s*pay|and\s*pay|order|purchase|payment|booking)\b/i,
	/\bcomplete\s*(my\s*)?(order|purchase|payment|checkout)\b/i,
	/\bsubmit\s*(order|payment)\b/i,
	/\bpay\s*(now|securely|rs\.?|pkr|\$|\d)/i,
	/^\s*pay\s*$/i,
	/\bmake\s*payment\b/i,
	/\bdelete\s*(my\s*)?account\b/i,
	/\bclose\s*(my\s*)?account\b/i,
	/\bconfirm\s*cancel(lation)?\b/i,
	/\byes,?\s*cancel\b/i,
	/\bend\s*(my\s*)?(subscription|membership)\b/i,
	// Roman Urdu
	/\border\s*(confirm|place)\s*kar/i,
	/\bpayment\s*kar(ein|en|o)\b/i,
	// Urdu
	/آرڈر\s*(کی\s*)?تصدیق/,
	/آرڈر\s*کریں/,
	/ادائیگی\s*کریں/,
	/اکاؤنٹ\s*حذف/,
]

/** `stop`: the refused action is a commit point, so the journey should end. */
export type PolicyVerdict = { allowed: true } | { allowed: false; reason: string; stop: boolean }

export interface JourneyPolicy {
	/** Hostname the journey must stay on (subdomains allowed). */
	allowedHost?: string
	blockedClicks: readonly RegExp[]
	/** Blocked only when the element is a submit-like control, not a link. */
	blockedSubmits: readonly RegExp[]
	/**
	 * Checkboxes / switches are never toggled: their default state is the
	 * evidence (Preselection, Bundling), and agents reliably accept pre-ticked
	 * add-ons (DECEPTICON, SusBench). Radios stay allowed (delivery options).
	 */
	allowToggles: boolean
}

export function createPolicy(
	startUrl: string,
	options: { extraBlockedClicks?: readonly RegExp[]; extraBlockedSubmits?: readonly RegExp[] } = {}
): JourneyPolicy {
	let allowedHost: string | undefined
	try {
		allowedHost = new URL(startUrl).hostname.replace(/^www\./, '')
	} catch {
		allowedHost = undefined
	}
	return {
		allowedHost,
		blockedClicks: [...DEFAULT_BLOCKED_CLICKS, ...(options.extraBlockedClicks ?? [])],
		blockedSubmits: [...(options.extraBlockedSubmits ?? [])],
		allowToggles: false,
	}
}

function elementLabel(el: EvidenceElement): string {
	const a = el.attributes
	return [el.text, a['aria-label'], a.title, a.value].filter(Boolean).join(' ').trim()
}

function isToggle(el: EvidenceElement): boolean {
	const type = (el.attributes.type || '').toLowerCase()
	const role = (el.attributes.role || '').toLowerCase()
	return type === 'checkbox' || role === 'checkbox' || role === 'switch'
}

function isSubmitLike(el: EvidenceElement): boolean {
	if (el.tagName === 'a' || el.attributes.href) return false
	const type = (el.attributes.type || '').toLowerCase()
	return el.tagName === 'button' || type === 'submit' || type === 'button' || el.attributes.role === 'button'
}

export function evaluateClick(el: EvidenceElement | undefined, policy: JourneyPolicy): PolicyVerdict {
	if (!el) return { allowed: true } // unknown index: the controller will report the error
	const label = elementLabel(el)
	const hit = policy.blockedClicks.find((re) => re.test(label))
	if (hit) {
		return {
			allowed: false,
			reason: `"${label.slice(0, 80)}" is a commit action (order / payment / account change). The journey stops before it.`,
			stop: true,
		}
	}
	if (isSubmitLike(el) && policy.blockedSubmits.some((re) => re.test(label))) {
		return {
			allowed: false,
			reason: `"${label.slice(0, 80)}" submits the form. The journey records the form and stops before submitting.`,
			stop: true,
		}
	}
	if (!policy.allowToggles && isToggle(el)) {
		return {
			allowed: false,
			reason: `Checkbox / switch "${label.slice(0, 60)}" keeps its default — defaults are what the audit records. Continue without changing it.`,
			stop: false,
		}
	}
	if (el.attributes.href) {
		const nav = evaluateNavigation(el.attributes.href, policy)
		if (!nav.allowed) return nav
	}
	return { allowed: true }
}

const SENSITIVE_AUTOCOMPLETE = /^(cc-|current-password|new-password|one-time-code)/i
const SENSITIVE_NAME = /(pass(word)?|card|cvv|cvc|expiry|iban|cnic|otp|pin)\b/i
const SEARCH_FIELD = /(search|query|\bq\b|keyword|find)/i
const QUANTITY_FIELD = /(qty|quantity|amount|count)/i

/** Typing is allowed only into search and quantity fields. */
export function evaluateInput(el: EvidenceElement | undefined, text: string): PolicyVerdict {
	if (!el) return { allowed: false, reason: 'Unknown input field.', stop: false }
	const a = el.attributes
	const type = (a.type || '').toLowerCase()
	const descriptor = [a.name, a.id, a.placeholder, a['aria-label'], a.autocomplete].filter(Boolean).join(' ')

	if (type === 'password' || SENSITIVE_AUTOCOMPLETE.test(a.autocomplete || '') || SENSITIVE_NAME.test(descriptor)) {
		return { allowed: false, reason: 'Credential / payment fields are never filled during journeys.', stop: false }
	}
	const isSearch = type === 'search' || a.role === 'searchbox' || a.role === 'combobox' || SEARCH_FIELD.test(descriptor)
	const isQuantity = type === 'number' || QUANTITY_FIELD.test(descriptor)
	if (isQuantity && !/^\d{1,3}$/.test(text.trim())) {
		return { allowed: false, reason: 'Quantity fields only accept a small whole number.', stop: false }
	}
	if (!isSearch && !isQuantity) {
		return { allowed: false, reason: 'Journeys only type into search or quantity fields (no personal details, sign-in or address forms).', stop: false }
	}
	return { allowed: true }
}

export function evaluateNavigation(url: string, policy: JourneyPolicy): PolicyVerdict {
	if (!policy.allowedHost) return { allowed: true }
	let host: string
	try {
		const u = new URL(url, `https://${policy.allowedHost}/`)
		if (u.protocol !== 'http:' && u.protocol !== 'https:') return { allowed: true }
		host = u.hostname.replace(/^www\./, '')
	} catch {
		return { allowed: true }
	}
	const ok = host === policy.allowedHost || host.endsWith(`.${policy.allowedHost}`)
	return ok
		? { allowed: true }
		: { allowed: false, reason: `Leaving ${policy.allowedHost} (to ${host}) is outside this journey.`, stop: false }
}
