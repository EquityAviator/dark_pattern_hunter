/**
 * Milestone detection — which kind of page state is this?
 *
 * Rules first (URL + visible text + form controls), so detection is cheap and
 * deterministic. English, Urdu and Roman Urdu cues for Pakistani e-commerce.
 */
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import type { MilestoneId, MilestoneRule } from './types'

const hasPasswordField = (s: EvidenceSnapshot) =>
	s.elements.some((e) => (e.attributes.type || '').toLowerCase() === 'password')

/** Order-commit controls only exist on the final checkout / payment step. */
const COMMIT_CONTROL =
	/\b(place\s*(my\s*)?order|confirm\s*(order|&\s*pay|and\s*pay|payment)|pay\s*now|complete\s*(order|purchase|payment))\b|آرڈر\s*(کی\s*)?تصدیق/i
export const PAYMENT_OPTION = /\b(cash\s+on\s+delivery|cod|jazz\s*cash|easy\s*paisa|credit|debit|card|wallet|bank\s+transfer|installments?)\b/i

/**
 * Payment step evidence from controls, never from page text alone: Daraz-style
 * headers/footers list payment methods on every page.
 */
const hasPaymentControls = (s: EvidenceSnapshot) =>
	s.elements.some((e) => /^cc-/i.test(e.attributes.autocomplete || '')) ||
	s.elements.some((e) => COMMIT_CONTROL.test(e.text)) ||
	s.formControls.filter((c) => c.type === 'radio' && PAYMENT_OPTION.test(c.label)).length >= 2

const ADDRESS_FIELD = /(address|street|city|province|area|postal|zip|landmark)/i

/** The page asks for an address (an empty or editable address field): a wall J1 reports, never fills. */
export const hasAddressForm = (s: EvidenceSnapshot): boolean =>
	s.elements.some(
		(e) =>
			(e.tagName === 'input' || e.tagName === 'textarea') &&
			(e.attributes.type ?? 'text').toLowerCase() !== 'hidden' &&
			ADDRESS_FIELD.test([e.attributes.name, e.attributes.id, e.attributes.placeholder, e.attributes.autocomplete].join(' '))
	)

/** Shipping step evidence: address inputs or a delivery-option choice. */
const hasShippingControls = (s: EvidenceSnapshot) =>
	s.elements.some(
		(e) =>
			e.tagName === 'input' &&
			ADDRESS_FIELD.test([e.attributes.name, e.attributes.id, e.attributes.placeholder, e.attributes.autocomplete].join(' '))
	) || s.formControls.some((c) => c.type === 'radio' && /(deliver|shipping|courier|pickup|express|standard)/i.test(c.label))

export const MILESTONE_RULES: readonly MilestoneRule[] = [
	{
		// Bot challenge: journeys stop and report it, never solve it.
		id: 'captcha',
		urlHints: [/captcha|challenge|punish|verify-human/i],
		textHints: [
			/verify\s+(that\s+)?you\s+are\s+(a\s+)?human/i,
			/i'?m\s+not\s+a\s+robot/i,
			/\b(re)?captcha\b/i,
			/slide\s+to\s+(verify|complete|unlock)/i,
			/please\s+complete\s+the\s+security\s+check/i,
			/unusual\s+traffic\s+from\s+your/i,
		],
		minTextHits: 1,
	},
	{
		id: 'payment',
		urlHints: [/\/(payment|pay|billing)(\/|\?|$)/i, /[?&]step=payment/i],
		textHints: [
			/select\s+payment\s+method/i,
			/payment\s+method/i,
			/cash\s+on\s+delivery/i,
			/\b(jazzcash|easypaisa|credit\s*\/?\s*debit\s+card)\b/i,
			/ادائیگی\s+کا\s+طریقہ/,
		],
		minTextHits: 1,
		requiresControl: hasPaymentControls,
		// A commit button, card fields or 2+ payment-method radios only occur on the payment step.
		controlSufficient: true,
	},
	{
		id: 'shipping',
		urlHints: [/\/(shipping|delivery|address)(\/|\?|$)/i, /[?&]step=(shipping|delivery|address)/i],
		textHints: [
			/shipping\s+(address|method|option)/i,
			/delivery\s+(address|option|method|fee|charges)/i,
			/standard\s+delivery/i,
			/ڈیلیوری/,
		],
		minTextHits: 1,
		requiresControl: hasShippingControls,
	},
	{
		id: 'checkout',
		urlHints: [/\/checkout/i, /\/(order|place-?order)(\/|\?|$)/i],
		textHints: [/order\s+summary/i, /\bcheckout\b/i, /proceed\s+to\s+pay/i, /items?\s+total/i, /\btotal\b/i],
		minTextHits: 3,
	},
	{
		id: 'login-gate',
		urlHints: [/\/(login|signin|sign-in|auth)(\/|\?|$)/i],
		textHints: [/\b(log\s*in|sign\s*in)\b/i, /\bpassword\b/i, /continue\s+with\s+(google|facebook)/i, /لاگ\s*ان/],
		minTextHits: 2,
		requiresControl: hasPasswordField,
	},
	{
		id: 'signup',
		urlHints: [/\/(register|signup|sign-up|join|create-account)(\/|\?|$)/i],
		textHints: [/\b(sign\s*up|register|create\s+(an\s+)?account)\b/i, /confirm\s+password/i, /رجسٹر/],
		minTextHits: 2,
		requiresControl: hasPasswordField,
	},
	{
		id: 'cart',
		urlHints: [/\/(cart|basket|bag)(\/|\?|$)/i],
		textHints: [/(shopping\s+)?(cart|basket|bag)/i, /\bsubtotal\b/i, /proceed\s+to\s+checkout/i, /\bcheckout\b/i],
		minTextHits: 3,
	},
	{
		id: 'product',
		urlHints: [/\/(products?|item|p|dp)\/[^/?]+/i, /-i\d+(-s\d+)?\.html/i],
		textHints: [/add\s+to\s+(cart|bag|basket)/i, /buy\s+now/i, /\bquantity\b/i, /کارٹ\s+میں\s+شامل/],
		minTextHits: 2,
	},
	{
		id: 'listing',
		urlHints: [/\/(catalog|category|collections?|search|shop)(\/|\?|$)/i, /[?&](q|query|search|keyword)=/i],
		textHints: [/\b(sort\s+by|filter|results?\s+for|showing\s+\d+)/i, /\bitems?\s+found\b/i],
		minTextHits: 1,
	},
	{
		id: 'pricing',
		urlHints: [/\/(pricing|plans|membership|subscribe)(\/|\?|$)/i],
		textHints: [/\bper\s+month\b|\/\s*mo\b|\bmonthly\b/i, /\bfree\s+trial\b/i, /\bchoose\s+(a\s+)?plan\b/i],
		minTextHits: 2,
	},
	{
		id: 'cancellation',
		urlHints: [/\/(cancel|unsubscribe|close-account|membership\/end)/i],
		textHints: [
			/\bcancel\s+(my\s+)?(subscription|membership|plan)\b/i,
			/\bunsubscribe\b/i,
			/\bare\s+you\s+sure\b/i,
			// Offline-only cancellation ("To cancel …, call our helpline"): the Roach Motel page itself.
			/\bto\s+cancel\b[^.\n]{0,60}\b(call|phone|helpline|contact|e-?mail|visit)\b/i,
			/منسوخ\s+کرنے\s+کے\s+لیے[^۔\n]{0,60}(کال|ہیلپ\s*لائن|رابطہ)/,
			/\bcancel\s+karne\s+ke\s+liye\b[^.\n]{0,60}\b(call|helpline|rabta)\b/i,
		],
		minTextHits: 1,
	},
	{
		id: 'account',
		urlHints: [/\/(account|profile|settings|my-?account)(\/|\?|$)/i],
		textHints: [/\bmy\s+account\b/i, /\b(account|profile)\s+settings\b/i, /\border\s+history\b/i],
		minTextHits: 1,
	},
	{
		// Site root (path "/" with no query, or a localised root like /en).
		id: 'home',
		urlHints: [/^\/([a-z]{2}(-[a-z]{2})?\/?)?$/i],
	},
	{
		// A visible modal / overlay layer covering a meaningful share of the view.
		id: 'popup',
		requiresControl: (s) => s.overlays.some((o) => o.kind === 'dialog' || o.viewportCoverage >= 0.25),
	},
]

function urlPathAndQuery(url: string): string {
	try {
		const u = new URL(url)
		return `${u.pathname}${u.search}`
	} catch {
		return url
	}
}

/**
 * Milestones the snapshot matches, most specific first.
 * - Rules with `requiresControl`: the control check is mandatory, plus a URL
 *   hint or the text quota (page text alone is never enough — shared headers
 *   and footers repeat checkout words on every page).
 * - Other rules: a URL hint plus one text hint, or the text quota.
 * - Control-only rules (no URL / text hints): the control check alone.
 */
export function detectMilestones(snapshot: EvidenceSnapshot): MilestoneId[] {
	const path = urlPathAndQuery(snapshot.url)
	const text = snapshot.visibleText
	const out: MilestoneId[] = []
	const byUrl = new Set<MilestoneId>()
	for (const rule of MILESTONE_RULES) {
		const controlHit = rule.requiresControl ? rule.requiresControl(snapshot) : true
		if (!rule.urlHints && !rule.textHints) {
			if (rule.requiresControl && controlHit) out.push(rule.id)
			continue
		}
		if (!controlHit) continue
		const urlHit = rule.urlHints?.some((re) => re.test(path)) ?? false
		const textHits = rule.textHints?.filter((re) => re.test(text)).length ?? 0
		const quota = rule.minTextHits ?? 1
		const matched =
			(!!rule.controlSufficient && !!rule.requiresControl) ||
			(urlHit && (textHits >= 1 || !rule.textHints || !!rule.requiresControl)) ||
			textHits >= quota
		if (matched) out.push(rule.id)
		if (matched && urlHit) byUrl.add(rule.id)
	}
	// A funnel page whose URL names its stage keeps only URL-backed funnel stages:
	// a cart page says "Proceed to checkout", "Order summary" and "Total" too, and
	// must not count as the checkout step (that would make cart fees look late).
	if (out.some((m) => FUNNEL_STAGES.has(m) && byUrl.has(m))) {
		return out.filter((m) => !FUNNEL_STAGES.has(m) || byUrl.has(m))
	}
	return out
}

const FUNNEL_STAGES = new Set<MilestoneId>(['product', 'cart', 'checkout', 'shipping', 'payment'])
