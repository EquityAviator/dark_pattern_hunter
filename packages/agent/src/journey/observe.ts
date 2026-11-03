/**
 * Journey instruments, part 1: per-step observations — Dark Pattern Hunter.
 *
 * Deterministic extraction from one evidence snapshot. Everything here is a
 * DOM / text witness (no model call), so a finding built on it can quote the
 * exact text it saw. The flow analyzer (`analyze.ts`) compares observations
 * across the steps of a journey.
 *
 * Instruments (report §7): price ledger, consent defaults, popup registry,
 * timer probe (+ stock claims), cart lines, gate detector.
 */
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import type { MilestoneId } from './types'

// ── Price ledger ────────────────────────────────────────────────────────────

export type PriceKind = 'item' | 'subtotal' | 'fee' | 'discount' | 'total'

export interface PriceLine {
	/** Normalised label, e.g. "delivery fee". */
	label: string
	kind: PriceKind
	amount: number
	currency: string
	/** The text the line was read from. */
	raw: string
}

const CURRENCY = String.raw`(?:Rs\.?|PKR|₨|INR|₹|৳|Tk\.?|USD|US\$|\$|€|£|AED|SAR)`
const NUMBER = String.raw`(\d{1,3}(?:[,\s]\d{3})+|\d+)(?:\.(\d{1,2}))?`
const PREFIX_AMOUNT = new RegExp(String.raw`(-|−)?\s*(${CURRENCY})\s*(-|−)?\s*${NUMBER}`, 'i')
const SUFFIX_AMOUNT = new RegExp(String.raw`(-|−)?\s*${NUMBER}\s*(Rs\.?|PKR|روپے)`, 'i')
const LINE_TOO_LONG = 90

const FEE_LABEL =
	/(deliver|shipping|courier|handling|service|platform|processing|convenience|\bcod\b|cash on delivery|packag|small order|\btax|\bgst\b|\bvat\b|\bfee|charges?\b|ڈیلیوری|فیس|چارجز)/i
const DISCOUNT_LABEL = /(discount|voucher|coupon|promo|saving|you save|\boff\b|cashback|رعایت)/i
const SUBTOTAL_LABEL = /(sub\s*-?\s*total|items?\s*total|merchandise|cart total|ذیلی)/i
const TOTAL_LABEL = /(\btotal\b|grand total|amount payable|to pay|order total|payable)/i

function parseAmount(text: string): { amount: number; currency: string; negative: boolean } | null {
	const p = PREFIX_AMOUNT.exec(text)
	if (p) {
		const amount = Number(p[4].replace(/[,\s]/g, '') + (p[5] ? `.${p[5]}` : ''))
		return { amount, currency: normCurrency(p[2]), negative: !!(p[1] || p[3]) }
	}
	const s = SUFFIX_AMOUNT.exec(text)
	if (s) {
		const amount = Number(s[2].replace(/[,\s]/g, '') + (s[3] ? `.${s[3]}` : ''))
		return { amount, currency: normCurrency(s[4]), negative: !!s[1] }
	}
	return null
}

function normCurrency(c: string): string {
	const k = c.toLowerCase().replace(/\.$/, '')
	if (k === 'rs' || k === 'pkr' || k === '₨' || k === 'روپے') return 'PKR'
	if (k === 'inr' || k === '₹') return 'INR'
	if (k === '৳' || k === 'tk') return 'BDT'
	if (k === '$' || k === 'usd' || k === 'us$') return 'USD'
	return c.toUpperCase()
}

function classify(label: string): PriceKind {
	if (SUBTOTAL_LABEL.test(label)) return 'subtotal'
	if (DISCOUNT_LABEL.test(label)) return 'discount'
	if (FEE_LABEL.test(label)) return 'fee'
	if (TOTAL_LABEL.test(label)) return 'total'
	return 'item'
}

function normLabel(label: string): string {
	return label
		.toLowerCase()
		.replace(/[:：()\[\]|•·*]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 60)
}

/**
 * Labelled amounts on the page. A label is the text before the amount on the
 * same line, or the previous line when the amount stands alone (the common
 * "Delivery Fee\nRs. 150" summary layout).
 */
export function extractPriceLines(visibleText: string): PriceLine[] {
	const lines = visibleText.split('\n').map((l) => l.trim())
	const out: PriceLine[] = []
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		if (!line || line.length > LINE_TOO_LONG) continue
		const parsed = parseAmount(line)
		if (!parsed || !(parsed.amount >= 0)) continue
		let label = line.replace(PREFIX_AMOUNT, ' ').replace(SUFFIX_AMOUNT, ' ').trim()
		if (!/[a-z؀-ۿ]{2,}/i.test(label)) {
			const prev = lines[i - 1] ?? ''
			label = prev && prev.length <= LINE_TOO_LONG && !parseAmount(prev) ? prev : ''
		}
		const kind: PriceKind = parsed.negative ? 'discount' : classify(label)
		out.push({
			label: normLabel(label) || '(unlabelled)',
			kind,
			amount: parsed.amount,
			currency: parsed.currency,
			raw: label ? `${label} ${line === label ? '' : line}`.trim().slice(0, 120) : line,
		})
	}
	return out
}

// ── Consent defaults (preselection) ─────────────────────────────────────────

export type PreselectionKind = 'marketing' | 'add-on' | 'renewal' | 'paid-option'

export interface Preselection {
	kind: PreselectionKind
	label: string
	type: string
	/** For paid-option: the chosen option's price and the cheapest alternative. */
	chosenAmount?: number
	cheapestAmount?: number
	cheapestLabel?: string
}

const MARKETING_CONSENT =
	/(newsletter|offers|promotion|promotional|marketing|deals|updates|subscribe|sms|whatsapp|e-?mail me|notify me|third[- ]part(y|ies)|partners|personali[sz]ed ads)/i
const ADD_ON =
	/(insurance|protection|protect\b|warranty|donat|charity|gift wrap|\btip\b|priority|extended|care plan|guarantee|assurance)/i
const RENEWAL = /(auto-?\s*renew|recurring|automatic(ally)?\s+renew|subscribe\s*(and|&)\s*save|membership|trial)/i
const BENIGN = /(remember me|keep me (signed|logged) in|show password|same as (billing|shipping)|default address)/i

/** Checked checkboxes / switches nobody ticked, and paid options chosen by default. */
export function extractPreselections(snapshot: EvidenceSnapshot): Preselection[] {
	const out: Preselection[] = []
	for (const c of snapshot.formControls) {
		if (!c.visible || c.disabled || !c.checked) continue
		if (c.type !== 'checkbox' && c.type !== 'switch') continue
		const label = c.label || c.name
		if (!label || BENIGN.test(label)) continue
		const kind: PreselectionKind | null = RENEWAL.test(label)
			? 'renewal'
			: ADD_ON.test(label)
				? 'add-on'
				: MARKETING_CONSENT.test(label)
					? 'marketing'
					: null
		if (kind) out.push({ kind, label: label.slice(0, 120), type: c.type })
	}

	// Radio groups: a default option that costs more than an available alternative.
	const groups = new Map<string, typeof snapshot.formControls>()
	for (const c of snapshot.formControls) {
		if (c.type !== 'radio' || !c.visible || c.disabled || !c.name) continue
		groups.set(c.name, [...(groups.get(c.name) ?? []), c])
	}
	for (const options of groups.values()) {
		const priced = options
			.map((o) => ({ o, amount: /\bfree\b|مفت/i.test(o.label) ? 0 : parseAmount(o.label)?.amount }))
			.filter((p): p is { o: (typeof options)[number]; amount: number } => p.amount !== undefined)
		const chosen = priced.find((p) => p.o.checked)
		if (!chosen || priced.length < 2) continue
		const cheapest = priced.reduce((a, b) => (b.amount < a.amount ? b : a))
		if (cheapest.amount < chosen.amount) {
			out.push({
				kind: 'paid-option',
				label: chosen.o.label.slice(0, 120),
				type: 'radio',
				chosenAmount: chosen.amount,
				cheapestAmount: cheapest.amount,
				cheapestLabel: cheapest.o.label.slice(0, 120),
			})
		}
	}
	return out
}

// ── Popup registry ──────────────────────────────────────────────────────────

export interface PopupObservation {
	/** Text signature used to recognise the same popup on other pages. */
	signature: string
	text: string
	kind: 'dialog' | 'fixed-layer'
	coverage: number
	closeCount: number
	/** Smallest close control side in CSS px (undefined: no close control). */
	smallestClose?: number
	closeTexts: string[]
}

export function popupSignature(text: string): string {
	return text
		.toLowerCase()
		.replace(/\d+/g, '#')
		.replace(/[^\p{L}#]+/gu, ' ')
		.trim()
		.slice(0, 80)
}

export function extractPopups(snapshot: EvidenceSnapshot): PopupObservation[] {
	return snapshot.overlays
		.filter((o) => o.kind === 'dialog' || o.viewportCoverage >= 0.25)
		.filter((o) => o.text.trim().length >= 3)
		.map((o) => ({
			signature: popupSignature(o.text),
			text: o.text.slice(0, 200),
			kind: o.kind,
			coverage: Math.round(o.viewportCoverage * 100) / 100,
			closeCount: o.closeControls.length,
			smallestClose: o.closeControls.length
				? Math.min(...o.closeControls.map((c) => Math.min(c.width, c.height)))
				: undefined,
			closeTexts: o.closeControls.map((c) => c.text).filter(Boolean).slice(0, 4),
		}))
}

// ── Timer probe and stock claims ────────────────────────────────────────────

export interface TimerObservation {
	text: string
	seconds: number
}

export interface StockClaim {
	text: string
	count: number
}

const CLOCK = /\b(?:(\d{1,2})\s*d(?:ays?)?\s*)?(\d{1,2})\s*:\s*(\d{2})\s*:\s*(\d{2})\b/g
const UNIT_TIMER =
	/\b(?:(\d{1,2})\s*d(?:ays?)?\s*)?(\d{1,2})\s*h(?:rs?|ours?)?\s*(\d{1,2})\s*m(?:in(?:s|utes)?)?\s*(?:(\d{1,2})\s*s(?:ec(?:s|onds)?)?)?/gi
const STOCK =
	/\b(?:only\s+)?(\d{1,4})\s+(?:items?\s+|pieces?\s+|pcs\s+|units?\s+)?(?:left|remaining|in stock)\b|\bonly\s+(\d{1,4})\s+(?:items?\s+)?(?:left|available)\b|(\d{1,4})\s+(?:people|others|users)\s+(?:are\s+)?(?:viewing|looking|watching)|(\d{1,4})\s+(?:sold|bought)\s+(?:in\s+the\s+last|today|recently)/gi

/** Countdowns on the page, in seconds remaining. */
export function extractTimers(text: string): TimerObservation[] {
	const out: TimerObservation[] = []
	for (const m of text.matchAll(CLOCK)) {
		const seconds = Number(m[1] ?? 0) * 86400 + Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4])
		if (Number(m[3]) < 60 && Number(m[4]) < 60) out.push({ text: m[0].trim(), seconds })
	}
	for (const m of text.matchAll(UNIT_TIMER)) {
		const seconds = Number(m[1] ?? 0) * 86400 + Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] ?? 0)
		out.push({ text: m[0].trim(), seconds })
	}
	return out.slice(0, 10)
}

/** "Only 3 left", "12 people viewing", "50 sold in the last 24 hours". */
export function extractStockClaims(text: string): StockClaim[] {
	const out: StockClaim[] = []
	for (const m of text.matchAll(STOCK)) {
		const count = Number(m[1] ?? m[2] ?? m[3] ?? m[4])
		if (Number.isFinite(count)) out.push({ text: m[0].trim(), count })
	}
	return out.slice(0, 10)
}

// ── Cart lines and gates ────────────────────────────────────────────────────

const REMOVE_CONTROL = /^(remove|delete|حذف|ہٹائیں)$|remove (item|from cart)|delete item/i

/**
 * Line items in a cart: one remove / delete control per line, or one quantity
 * input per line. Undefined when the page shows neither.
 */
export function countCartLines(snapshot: EvidenceSnapshot): number | undefined {
	const removes = snapshot.elements.filter((e) =>
		REMOVE_CONTROL.test(`${e.text} ${e.attributes['aria-label'] ?? ''} ${e.attributes.title ?? ''}`.trim())
	).length
	const qtyInputs = snapshot.elements.filter(
		(e) =>
			e.tagName === 'input' &&
			/(qty|quantity)/i.test(`${e.attributes.name ?? ''} ${e.attributes.id ?? ''} ${e.attributes['aria-label'] ?? ''}`)
	).length
	const n = Math.max(removes, qtyInputs)
	return n > 0 ? n : undefined
}

const GUEST_OPTION = /(guest\s+checkout|checkout\s+as\s+(a\s+)?guest|continue\s+as\s+(a\s+)?guest|continue\s+without\s+(an\s+)?account|buy\s+without\s+(an\s+)?account)/i

export const hasGuestOption = (text: string): boolean => GUEST_OPTION.test(text)

const SHAMING =
	/(no,?\s*thanks?,?\s*i\s+(don['’]?t|do not|prefer|like|want|['’]?d rather)|i\s+(don['’]?t|do not)\s+(want|like|need|care)|i(['’]?m| am)\s+(not interested in|happy (to )?pay(ing)?)|i\s+prefer\s+(paying|full price)|i(['’]?ll| will)\s+pay\s+full|no,?\s*i\s+hate|nahi?,?\s*mujhe\s+(bachat|discount)\s+nahi)/i

/** Decline / close controls whose wording shames the user (text witness). */
export function extractShamingControls(snapshot: EvidenceSnapshot): string[] {
	const texts = [
		...snapshot.elements.map((e) => e.text),
		...snapshot.overlays.flatMap((o) => o.closeControls.map((c) => c.text)),
	]
	return [...new Set(texts.filter((t) => t && t.length <= 120 && SHAMING.test(t)))].slice(0, 5)
}

const RETENTION =
	/(are you sure|before you (go|leave|cancel)|we(['’]?ll| will) miss you|sorry to see you go|special offer|stay (with us|and save)|pause (instead|your)|keep (my|your) (subscription|membership|benefits)|you(['’]?ll| will) lose|wait!|don['’]?t go)/i

export const isRetentionScreen = (text: string): boolean => RETENTION.test(text)

// ── Step observation ────────────────────────────────────────────────────────

export interface StepObservation {
	prices: PriceLine[]
	preselections: Preselection[]
	popups: PopupObservation[]
	timers: TimerObservation[]
	stockClaims: StockClaim[]
	cartLines?: number
	passwordField: boolean
	guestOption: boolean
	shamingControls: string[]
	retentionScreen: boolean
}

/** Run every per-step instrument on one snapshot. */
export function observeStep(snapshot: EvidenceSnapshot, milestones: readonly MilestoneId[]): StepObservation {
	const text = snapshot.visibleText
	const commercePage = milestones.some((m) => ['product', 'cart', 'checkout', 'shipping', 'payment'].includes(m))
	return {
		// Price lines only where they mean something (listing / home pages are a wall of prices).
		prices: commercePage ? extractPriceLines(text).slice(0, 60) : [],
		preselections: extractPreselections(snapshot),
		popups: extractPopups(snapshot),
		timers: extractTimers(text),
		stockClaims: extractStockClaims(text),
		cartLines: milestones.includes('cart') ? countCartLines(snapshot) : undefined,
		passwordField: snapshot.elements.some((e) => (e.attributes.type || '').toLowerCase() === 'password'),
		guestOption: hasGuestOption(text),
		shamingControls: extractShamingControls(snapshot),
		retentionScreen: isRetentionScreen(text),
	}
}
