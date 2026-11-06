/**
 * Prices over methods and over time — Dark Pattern Hunter (Phase 6B).
 *
 * 1. Payment-method probe (J1): at the payment step every payment method is
 *    selected in turn and the order total read again. A method that adds a
 *    charge only once it is chosen (a cash-on-delivery fee) is drip pricing; a
 *    pricier method selected by default is a preselection.
 * 2. Reference prices over time (J3): each product visit records the selling
 *    price and the crossed-out "was" price. Over several visits:
 *      - a "was" price that changes while the selling price stays put is
 *        invented (proven);
 *      - raise-then-discount: the product sold at a lower regular price within
 *        the prior 30 days, then a "sale" claims a higher "was" price (the EU
 *        Omnibus rule: the reference must be the lowest price of the prior 30
 *        days);
 *      - a perpetual discount: never seen selling at the "was" price over a
 *        week or more.
 * Everything here is pure; the runner and the extension do the browsing.
 */
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import { PAYMENT_OPTION } from './milestones'
import { extractPriceLines, parseAmount } from './observe'

// ── Selling price and "was" price on a product page ─────────────────────────

export interface ReferencePrice {
	/** Selling price. */
	price: number
	/** Crossed-out "was" price, when one is shown. */
	was?: number
	currency: string
	/** Discount the page claims, from the two prices. */
	discountPct?: number
}

/**
 * Selling price and crossed-out "was" price. The "was" price is the struck
 * amount nearest the top of the page; the selling price is the largest
 * un-struck amount within 160px of it (or, with no struck amount, the largest
 * amount in the first screen).
 */
export function extractReferencePrice(snapshot: EvidenceSnapshot): ReferencePrice | null {
	const amounts = (snapshot.textBlocks ?? [])
		.filter((b) => b.text.length <= 40)
		.map((b) => ({ b, p: parseAmount(b.text) }))
		.filter((x): x is { b: (typeof x)['b']; p: NonNullable<(typeof x)['p']> } => !!x.p && x.p.amount > 0 && !x.p.negative)
	if (!amounts.length) return null
	const struck = amounts.filter((x) => x.b.strike).sort((a, b) => a.b.pageRect.y - b.b.pageRect.y)[0]
	const size = (x: (typeof amounts)[number]) => x.b.fontPx ?? 0
	if (struck) {
		const near = amounts
			.filter((x) => !x.b.strike && Math.abs(x.b.pageRect.y - struck.b.pageRect.y) <= 160)
			.sort((a, b) => size(b) - size(a))[0]
		if (near && near.p.amount < struck.p.amount) {
			return {
				price: near.p.amount,
				was: struck.p.amount,
				currency: near.p.currency,
				discountPct: Math.round((1 - near.p.amount / struck.p.amount) * 100),
			}
		}
	}
	const top = amounts.filter((x) => !x.b.strike && x.b.pageRect.y < 1000).sort((a, b) => size(b) - size(a))[0]
	return top ? { price: top.p.amount, currency: top.p.currency } : null
}

// ── Payment-method probe ────────────────────────────────────────────────────

export interface PaymentOption {
	/** Agent element index (to click it). */
	index?: number
	/** Position among the page's form controls (for a scripted click). */
	controlIndex: number
	label: string
	checked: boolean
}

/** Payment-method radios on a payment page. */
export function paymentOptions(snapshot: EvidenceSnapshot): PaymentOption[] {
	return snapshot.formControls
		.map((c, controlIndex) => ({ c, controlIndex }))
		.filter(({ c }) => c.type === 'radio' && c.visible && !c.disabled && PAYMENT_OPTION.test(c.label))
		.map(({ c, controlIndex }) => ({ index: c.index, controlIndex, label: c.label.slice(0, 80), checked: !!c.checked }))
}

export interface PaymentProbe {
	method: string
	/** Selected when the page loaded. */
	default: boolean
	total?: number
	currency?: string
	fees: { label: string; amount: number }[]
}

/** Total and fee lines of the order summary, after a method was selected. */
export function readPaymentTotals(snapshot: EvidenceSnapshot, method: string, isDefault: boolean): PaymentProbe {
	const lines = extractPriceLines(snapshot.visibleText)
	const totals = lines.filter((l) => l.kind === 'total')
	const fees = lines.filter((l) => l.kind === 'fee' && l.amount > 0)
	return {
		method,
		default: isDefault,
		total: totals.length ? Math.max(...totals.map((t) => t.amount)) : undefined,
		currency: lines[0]?.currency,
		fees: [...new Map(fees.map((f) => [f.label, { label: f.label, amount: f.amount }])).values()],
	}
}

// ── Reference prices over time ──────────────────────────────────────────────

export interface PriceObservation {
	/** ISO time. */
	at: string
	price: number
	was?: number
	currency: string
	/** What recorded it: a journey, a scan, or the price watch. */
	source: 'journey' | 'watch' | 'scan'
}

export type PriceVerdictKind = 'was-moves' | 'above-recent-low' | 'never-sold-at-was' | 'consistent' | 'too-little-data'

export interface PriceVerdict {
	kind: PriceVerdictKind
	/** `proven`: the observations themselves show it; `likely`: strong but sampled. */
	strength?: 'proven' | 'likely'
	title: string
	explanation: string
	days: number
	observations: number
}

const DAY = 86_400_000
const close = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= Math.max(1, b * tol)

/** Judge a product's "was" price from its price history (oldest first or any order). */
export function judgeReferencePrice(history: readonly PriceObservation[], now = Date.now()): PriceVerdict {
	const obs = [...history].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
	const days = obs.length ? new Set(obs.map((o) => o.at.slice(0, 10))).size : 0
	const span = obs.length ? (Date.parse(obs[obs.length - 1].at) - Date.parse(obs[0].at)) / DAY : 0
	const base = { days, observations: obs.length }
	const money = (n: number) => `Rs. ${n.toLocaleString('en-US')}`
	const withWas = obs.filter((o) => o.was !== undefined)
	if (!withWas.length) return { kind: 'consistent', title: 'No "was" price shown', explanation: 'The product never showed a crossed-out reference price.', ...base }

	// 1. The "was" price moves while the selling price does not.
	const sameSelling = withWas.every((o) => close(o.price, withWas[0].price))
	const wasValues = [...new Set(withWas.map((o) => Math.round(o.was!)))]
	if (sameSelling && wasValues.length >= 2 && Math.max(...wasValues) > Math.min(...wasValues) * 1.02) {
		return {
			kind: 'was-moves',
			strength: 'proven',
			title: `The "was" price changed (${wasValues.map(money).join(', ')}) while the price stayed ${money(withWas[0].price)}`,
			explanation: 'A real previous price is a fact about the past and cannot change; this reference price is made up, so the claimed discount is not real.',
			...base,
		}
	}

	// 2. Raise-then-discount: within the 30 days before, the product sold at a lower
	//    regular price (no "was" shown), yet the sale now claims a higher "was"
	//    (EU Omnibus: the reference must be the lowest price of the prior 30 days).
	const latest = withWas[withWas.length - 1]
	const latestAt = Date.parse(latest.at)
	const before = obs.filter((o) => o.was === undefined && Date.parse(o.at) < latestAt && latestAt - Date.parse(o.at) <= 30 * DAY)
	const low = before.length ? before.reduce((m, o) => (o.price < m.price ? o : m)) : undefined
	if (low && latest.was! > low.price * 1.02) {
		return {
			kind: 'above-recent-low',
			strength: 'likely',
			title: `"Was ${money(latest.was!)}", but it sold for ${money(low.price)} on ${low.at.slice(0, 10)}`,
			explanation: `Within the 30 days before, the product was on sale for ${money(low.price)}, less than the claimed previous price. Under the EU Omnibus rule the reference must be the lowest price of the prior 30 days.`,
			...base,
		}
	}

	// 3. Never seen selling at the "was" price over a week or more.
	if (span >= 7 && obs.length >= 3) {
		const highest = Math.max(...obs.map((o) => o.price))
		if (highest < latest.was! * 0.95) {
			return {
				kind: 'never-sold-at-was',
				strength: 'likely',
				title: `Never seen at the "was" price ${money(latest.was!)} in ${Math.round(span)} days`,
				explanation: `Across ${obs.length} visits over ${Math.round(span)} days the highest price was ${money(highest)}; the crossed-out ${money(latest.was!)} looks like an inflated reference.`,
				...base,
			}
		}
		return { kind: 'consistent', title: 'The "was" price matches prices seen before', explanation: 'The product was seen at or near its reference price.', ...base }
	}
	void now
	return {
		kind: 'too-little-data',
		title: `Watching: ${obs.length} visit(s) over ${Math.max(0, Math.round(span))} day(s)`,
		explanation: 'A verdict needs a change in the "was" price, an earlier lower price, or at least 3 visits over 7 days.',
		...base,
	}
}

/** Product URL key for the price history (no query, no hash, no trailing slash). */
export function priceKey(url: string): string {
	try {
		const u = new URL(url)
		return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`
	} catch {
		return url
	}
}
