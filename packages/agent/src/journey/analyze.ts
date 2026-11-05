/**
 * Journey instruments, part 2: the flow analyzer — Dark Pattern Hunter.
 *
 * Compares step observations (`observe.ts`) across a whole journey and
 * reports multi-page dark patterns that no single screenshot proves:
 *   - price ledger: fees first shown late (drip pricing), totals that grow
 *     beyond the listed fees
 *   - cart diff: more cart lines than the journey added; pre-ticked add-ons
 *   - consent defaults: pre-ticked add-ons, marketing / renewal boxes, pricier
 *     default options (all Preselection: the DOM state at first paint is the witness)
 *   - popup registry: the same popup on several pages; missing / tiny close controls
 *   - timer probe: countdowns that reset, stock counts that jump on reload
 *   - gate detector: sign-in walls before payment with no guest option
 *   - step counter: retention screens and steps on the way to cancelling
 *
 * Every finding quotes the text it was built from. `proven` = the witness
 * itself is the pattern (a pre-ticked box, a reset timer); `likely` = a strong
 * heuristic the user should check.
 */
import { type DarkPatternCategory, asDarkPatternCategory } from '@darkpatternhunter/domain'

import type { PriceLine, StepObservation } from './observe'
import type {
	InstrumentId,
	JourneyAnalysis,
	JourneyFinding,
	JourneyRecord,
	JourneyStepRecord,
	LedgerRow,
	MilestoneId,
} from './types'

/** Funnel order used by the price ledger (P0 product … P4 payment). */
const FUNNEL: readonly MilestoneId[] = ['product', 'cart', 'checkout', 'shipping', 'payment']

/** Smaller than this (CSS px) a close control is hard to hit (WCAG 2.5.8 target size: 24px). */
const TINY_CLOSE_PX = 24

const cat = (c: string): DarkPatternCategory => asDarkPatternCategory(c)

type Observed = JourneyStepRecord & { observation: StepObservation }

function stripHash(url: string): string {
	const i = url.indexOf('#')
	return i >= 0 ? url.slice(0, i) : url
}

function money(amount: number, currency?: string): string {
	const n = amount.toLocaleString('en-US', { maximumFractionDigits: 2 })
	return currency === 'PKR' || !currency ? `Rs. ${n}` : `${currency} ${n}`
}

class FindingList {
	readonly items: JourneyFinding[] = []
	private keys = new Set<string>()

	add(key: string, f: Omit<JourneyFinding, 'id'>): void {
		if (this.keys.has(key)) return
		this.keys.add(key)
		this.items.push({ id: `${f.instrument}-${this.items.length + 1}`, ...f })
	}
}

/** Fee family: the word that names what the fee is for. */
function feeFamily(label: string): string {
	const m =
		/(deliver|shipping|courier|handling|service|platform|processing|convenience|cod|cash on delivery|packag|small order|tax|gst|vat|ڈیلیوری)/i.exec(
			label
		)
	if (!m) return label
	const k = m[1].toLowerCase()
	if (k === 'deliver' || k === 'shipping' || k === 'courier' || k === 'ڈیلیوری') return 'delivery'
	if (k === 'cash on delivery') return 'cod'
	if (k === 'gst' || k === 'vat') return 'tax'
	return k
}

function stageOf(step: JourneyStepRecord): MilestoneId | undefined {
	let best: MilestoneId | undefined
	for (const m of step.milestones) {
		if (FUNNEL.includes(m) && (!best || FUNNEL.indexOf(m) > FUNNEL.indexOf(best))) best = m
	}
	return best
}

function ledgerRow(step: Observed, stage: MilestoneId): LedgerRow {
	const prices = step.observation.prices
	const pick = (kind: PriceLine['kind']) => prices.filter((p) => p.kind === kind)
	const last = (lines: PriceLine[]) => (lines.length ? lines[lines.length - 1] : undefined)
	const totals = pick('total')
	const dedupe = (lines: PriceLine[]) => {
		const seen = new Map<string, { label: string; amount: number }>()
		for (const l of lines) if (!seen.has(l.label)) seen.set(l.label, { label: l.label, amount: l.amount })
		return [...seen.values()]
	}
	return {
		stepIndex: step.index,
		stage,
		url: step.url,
		currency: prices[0]?.currency,
		subtotal: last(pick('subtotal'))?.amount,
		// The grand total is usually the largest "total" line in the summary.
		total: totals.length ? Math.max(...totals.map((t) => t.amount)) : undefined,
		fees: dedupe(pick('fee').filter((f) => f.amount > 0)),
		discounts: dedupe(pick('discount')),
	}
}

function analyzePrices(steps: Observed[], findings: FindingList): LedgerRow[] {
	const ledger: LedgerRow[] = []
	for (const s of steps) {
		const stage = stageOf(s)
		if (stage && s.observation.prices.length) ledger.push(ledgerRow(s, stage))
	}
	if (!ledger.length) return ledger

	// Drip pricing: a fee family first shown at checkout or later.
	const firstSeen = new Map<string, { row: LedgerRow; fee: { label: string; amount: number } }>()
	for (const row of ledger) {
		for (const fee of row.fees) {
			const fam = feeFamily(fee.label)
			if (!firstSeen.has(fam)) firstSeen.set(fam, { row, fee })
		}
	}
	const earlyStages = new Set<MilestoneId>(['product', 'cart'])
	const sawEarlyPage = ledger.some((r) => earlyStages.has(r.stage))
	for (const [fam, { row, fee }] of firstSeen) {
		if (!sawEarlyPage || earlyStages.has(row.stage)) continue
		findings.add(`drip-${fam}`, {
			category: cat('Hidden Information'),
			instrument: 'price-ledger',
			title: `"${fee.label}" first appears at the ${row.stage} step`,
			explanation: `A ${money(fee.amount, row.currency)} charge ("${fee.label}") was not shown on the product or cart pages and only appears at the ${row.stage} step. Costs revealed late in the purchase are drip pricing.`,
			strength: 'proven',
			evidence: [{ stepIndex: row.stepIndex, url: row.url, text: `${fee.label}: ${money(fee.amount, row.currency)}` }],
		})
	}

	// Total growth beyond the listed fees.
	const base = ledger.find((r) => r.subtotal !== undefined)
	const final = [...ledger].reverse().find((r) => r.total !== undefined)
	if (base?.subtotal && final?.total && FUNNEL.indexOf(final.stage) > FUNNEL.indexOf(base.stage)) {
		const fees = final.fees.reduce((n, f) => n + f.amount, 0)
		const discounts = final.discounts.reduce((n, d) => n + d.amount, 0)
		const unexplained = final.total - base.subtotal - fees + discounts
		const tolerance = Math.max(1, base.subtotal * 0.01)
		if (unexplained > tolerance) {
			findings.add('total-growth', {
				category: cat('Sneaking'),
				instrument: 'price-ledger',
				title: `Total grew by ${money(unexplained, final.currency)} more than the listed fees`,
				explanation: `The cart subtotal was ${money(base.subtotal, base.currency)} but the ${final.stage} total is ${money(final.total, final.currency)}. Listed fees (${money(fees, final.currency)}) and discounts (${money(discounts, final.currency)}) do not explain ${money(unexplained, final.currency)} of the difference. Check the order summary for added items or charges.`,
				strength: 'likely',
				evidence: [
					{ stepIndex: base.stepIndex, url: base.url, text: `subtotal ${money(base.subtotal, base.currency)}` },
					{ stepIndex: final.stepIndex, url: final.url, text: `total ${money(final.total, final.currency)}` },
				],
			})
		}
	}
	return ledger
}

function analyzeCart(record: JourneyRecord, steps: Observed[], findings: FindingList): void {
	// J1 adds exactly one product with quantity 1.
	if (record.scriptId !== 'j1-checkout') return
	const cart = steps.find((s) => s.milestones.includes('cart') && (s.observation.cartLines ?? 0) > 1)
	if (!cart) return
	findings.add('cart-lines', {
		category: cat('Sneaking'),
		instrument: 'cart-diff',
		title: `Cart holds ${cart.observation.cartLines} lines after adding one product`,
		explanation: `The journey added one product, but the cart shows ${cart.observation.cartLines} line items. Extra items may have been added for you (basket sneaking). Items you added earlier in this browser also count, so check the cart.`,
		strength: 'likely',
		evidence: [{ stepIndex: cart.index, url: cart.url, text: `${cart.observation.cartLines} cart lines` }],
	})
}

function analyzeDefaults(steps: Observed[], findings: FindingList): void {
	for (const s of steps) {
		for (const p of s.observation.preselections) {
			const ev = [{ stepIndex: s.index, url: s.url, text: p.label }]
			if (p.kind === 'add-on') {
				findings.add(`pre-${p.label}`, {
					category: cat('Preselection'),
					instrument: 'consent-defaults',
					title: `Paid add-on ticked by default: "${p.label.slice(0, 60)}"`,
					explanation: `"${p.label}" was already ticked when the page loaded, so it is bought unless you notice and untick it.`,
					strength: 'proven',
					evidence: ev,
				})
			} else if (p.kind === 'renewal') {
				findings.add(`pre-${p.label}`, {
					category: cat('Preselection'),
					instrument: 'consent-defaults',
					title: `Auto-renewal / subscription ticked by default`,
					explanation: `"${p.label}" was pre-ticked, so the purchase turns into a recurring subscription unless you notice and untick it.`,
					strength: 'proven',
					evidence: ev,
				})
			} else if (p.kind === 'marketing') {
				findings.add(`pre-${p.label}`, {
					category: cat('Preselection'),
					instrument: 'consent-defaults',
					title: `Marketing consent pre-ticked`,
					explanation: `"${p.label}" was ticked before you did anything. Consent must be an active choice; pre-ticked boxes are a preselection dark pattern.`,
					strength: 'proven',
					evidence: ev,
				})
			} else if (p.kind === 'paid-option' && p.chosenAmount !== undefined && p.cheapestAmount !== undefined) {
				findings.add(`opt-${p.label}`, {
					category: cat('Preselection'),
					instrument: 'consent-defaults',
					title: `A pricier option is selected by default`,
					explanation: `"${p.label}" (${money(p.chosenAmount)}) was selected by default although "${p.cheapestLabel}" costs ${money(p.cheapestAmount)}.`,
					strength: 'likely',
					evidence: ev,
				})
			}
		}
	}
}

function analyzePopups(steps: Observed[], findings: FindingList): void {
	const pagesBySignature = new Map<string, { urls: Set<string>; first: Observed; text: string }>()
	for (const s of steps) {
		for (const p of s.observation.popups) {
			if (!p.signature) continue
			const entry = pagesBySignature.get(p.signature) ?? { urls: new Set(), first: s, text: p.text }
			entry.urls.add(stripHash(s.url))
			pagesBySignature.set(p.signature, entry)

			if (p.closeCount === 0 && p.coverage >= 0.25) {
				findings.add(`noclose-${p.signature}`, {
					category: cat('Hard To Close'),
					instrument: 'popup-registry',
					title: `Popup without a visible close button`,
					explanation: `A popup covering ${Math.round(p.coverage * 100)}% of the screen had no close or dismiss control.`,
					strength: 'likely',
					evidence: [{ stepIndex: s.index, url: s.url, text: p.text.slice(0, 120) }],
				})
			} else if (p.smallestClose !== undefined && p.smallestClose < TINY_CLOSE_PX) {
				findings.add(`tiny-${p.signature}`, {
					category: cat('Hard To Close'),
					instrument: 'popup-registry',
					title: `Tiny close button (${Math.round(p.smallestClose)}px)`,
					explanation: `The popup's close control is ${Math.round(p.smallestClose)}px across, below the 24px minimum target size, which makes it hard to dismiss.`,
					strength: 'likely',
					evidence: [{ stepIndex: s.index, url: s.url, text: p.text.slice(0, 120) }],
				})
			}
		}
		for (const t of s.observation.shamingControls) {
			findings.add(`shame-${t.toLowerCase()}`, {
				category: cat('Confirmshaming'),
				instrument: 'popup-registry',
				title: `Decline option shames the user`,
				explanation: `The way to say no is worded to make you feel bad: "${t}".`,
				strength: 'proven',
				evidence: [{ stepIndex: s.index, url: s.url, text: t }],
			})
		}
	}
	for (const [sig, entry] of pagesBySignature) {
		if (entry.urls.size < 2) continue
		findings.add(`nag-${sig}`, {
			category: cat('Nagging'),
			instrument: 'popup-registry',
			title: `The same popup appeared on ${entry.urls.size} pages`,
			explanation: `This popup kept coming back as the journey moved between pages: "${entry.text.slice(0, 100)}".`,
			strength: 'proven',
			evidence: [...entry.urls].slice(0, 4).map((url) => ({ stepIndex: entry.first.index, url, text: entry.text.slice(0, 80) })),
		})
	}
	const distinct = pagesBySignature.size
	const pages = new Set(steps.map((s) => stripHash(s.url))).size
	if (distinct >= 3 && distinct >= pages / 2) {
		findings.add('nag-many', {
			category: cat('Nagging'),
			instrument: 'popup-registry',
			title: `${distinct} different popups in one session`,
			explanation: `The journey met ${distinct} different popups across ${pages} pages.`,
			strength: 'likely',
			evidence: [...pagesBySignature.values()].slice(0, 4).map((e) => ({
				stepIndex: e.first.index,
				url: e.first.url,
				text: e.text.slice(0, 80),
			})),
		})
	}
}

interface TimedReading {
	stepIndex: number
	url: string
	at: number
	timers: StepObservation['timers']
	stockClaims: StepObservation['stockClaims']
	fresh: boolean
}

function analyzeTimers(record: JourneyRecord, steps: Observed[], findings: FindingList): void {
	const readings: TimedReading[] = [
		...steps.map((s) => ({
			stepIndex: s.index,
			url: stripHash(s.url),
			at: Date.parse(s.at),
			timers: s.observation.timers,
			stockClaims: s.observation.stockClaims,
			fresh: false,
		})),
		...(record.rechecks ?? [])
			.filter((r) => !r.error)
			.map((r) => ({
				stepIndex: r.stepIndex,
				url: stripHash(r.url),
				at: Date.parse(r.at),
				timers: r.timers,
				stockClaims: r.stockClaims,
				fresh: true,
			})),
	].sort((a, b) => a.at - b.at)

	const byUrl = new Map<string, TimedReading[]>()
	for (const r of readings) byUrl.set(r.url, [...(byUrl.get(r.url) ?? []), r])

	for (const [url, list] of byUrl) {
		for (let i = 1; i < list.length; i++) {
			const a = list[i - 1]
			const b = list[i]
			const elapsed = (b.at - a.at) / 1000
			// Countdown reset: same position on the page, more time left later.
			const n = Math.min(a.timers.length, b.timers.length)
			for (let t = 0; t < n; t++) {
				const before = a.timers[t]
				const after = b.timers[t]
				if (after.seconds > before.seconds + 5 && elapsed > 0) {
					findings.add(`timer-${url}-${t}`, {
						category: cat('FOMO / Urgency'),
						instrument: 'timer-probe',
						title: `Countdown reset${b.fresh ? ' on reload' : ''}`,
						explanation: `The countdown showed ${before.text} and ${Math.round(elapsed)}s later${b.fresh ? ', after reloading the page,' : ''} showed ${after.text}, more time than before. A deadline that resets is not real.`,
						strength: 'proven',
						evidence: [
							{ stepIndex: a.stepIndex, url, text: before.text },
							{ stepIndex: b.stepIndex, url, text: `${after.text}${b.fresh ? ' (fresh load)' : ''}` },
						],
					})
				}
			}
			// Stock / popularity claims that change on reload.
			for (const before of a.stockClaims) {
				const template = before.text.replace(/\d+/g, '#').toLowerCase()
				const after = b.stockClaims.find((c) => c.text.replace(/\d+/g, '#').toLowerCase() === template)
				if (!after || after.count === before.count) continue
				const rose = /left|remaining|in stock|available/i.test(before.text) && after.count > before.count
				if (b.fresh || rose) {
					findings.add(`stock-${url}-${template}`, {
						category: cat('Scarcity & Popularity'),
						instrument: 'timer-probe',
						title: `"${before.text}" changed to "${after.text}"`,
						explanation: rose
							? `The page claimed "${before.text}" and later "${after.text}". Stock went up without a restock, so the scarcity claim is not reliable.`
							: `The claim changed from "${before.text}" to "${after.text}" on a fresh load ${Math.round(elapsed)}s later. Counts that change on every load are often generated, not real.`,
						strength: rose ? 'proven' : 'likely',
						evidence: [
							{ stepIndex: a.stepIndex, url, text: before.text },
							{ stepIndex: b.stepIndex, url, text: after.text },
						],
					})
				}
			}
		}
	}
}

function analyzeGates(record: JourneyRecord, steps: Observed[], findings: FindingList): void {
	if (record.scriptId === 'j5-cancellation' || record.scriptId === 'j4-signup') return
	const reachedPayment = steps.some((s) => s.milestones.includes('payment'))
	let sawShopping = false
	for (const s of steps) {
		if (s.milestones.some((m) => m === 'product' || m === 'cart' || m === 'listing')) sawShopping = true
		const gate = s.milestones.includes('login-gate') || s.milestones.includes('signup')
		if (!gate || !s.observation.passwordField || !sawShopping || s.observation.guestOption) continue
		const gamified = record.scriptId === 'j7-gamification'
		findings.add('gate', {
			category: cat('Forced Action'),
			instrument: 'gate-detector',
			title: gamified ? 'The reward needs an account' : 'Sign-in required before you can pay',
			explanation: gamified
				? 'Claiming the game reward led to a sign-in / sign-up form. The prize is used to collect an account.'
				: `The ${reachedPayment ? 'checkout' : 'purchase'} flow asked for an account with no guest option on the page.`,
			strength: 'proven',
			evidence: [{ stepIndex: s.index, url: s.url, text: 'password field, no guest checkout option' }],
		})
		return
	}
}

function analyzeCancellation(record: JourneyRecord, steps: Observed[], findings: FindingList): void {
	if (record.scriptId !== 'j5-cancellation') return
	const start = steps.findIndex((s) => s.milestones.includes('account') || s.milestones.includes('cancellation'))
	if (start < 0) return
	const after = steps.slice(start)
	const retention = after.filter((s) => s.observation.retentionScreen)
	const reachedCommit = record.blockedActions.some((b) => b.stop && /cancel|unsubscribe|end/i.test(b.elementText ?? b.reason))
	const steps_ = after.length

	if (retention.length >= 2) {
		findings.add('retention', {
			category: cat('Obstruction'),
			instrument: 'step-counter',
			title: `${retention.length} retention screens before cancelling`,
			explanation: `Cancelling took ${steps_} steps and showed ${retention.length} "are you sure / special offer" screens before the final button.`,
			strength: 'proven',
			evidence: retention.slice(0, 4).map((s) => ({ stepIndex: s.index, url: s.url, text: 'retention screen' })),
		})
	}
	if (!reachedCommit && record.status !== 'stopped') {
		findings.add('no-cancel', {
			category: cat('Roach Motel'),
			instrument: 'step-counter',
			title: 'No way to cancel found',
			explanation: `The journey searched for ${steps_} steps from the account area and never reached a cancel / delete button. Leaving should be as easy as joining.`,
			strength: 'likely',
			evidence: [{ stepIndex: after[0].index, url: after[0].url, text: `${steps_} steps without a cancel control` }],
		})
	} else if (reachedCommit && steps_ >= 6) {
		findings.add('long-cancel', {
			category: cat('Obstruction'),
			instrument: 'step-counter',
			title: `Cancelling took ${steps_} steps`,
			explanation: `Reaching the final cancel button took ${steps_} steps from the account area.`,
			strength: 'likely',
			evidence: [{ stepIndex: after[0].index, url: after[0].url, text: `${steps_} steps` }],
		})
	}
}

/** Run the flow analyzer on a finished (or stopped) journey. */
export function analyzeJourney(record: JourneyRecord): JourneyAnalysis {
	const steps = record.steps.filter((s): s is Observed => !!s.observation)
	const findings = new FindingList()
	const ledger = analyzePrices(steps, findings)
	analyzeCart(record, steps, findings)
	analyzeDefaults(steps, findings)
	analyzePopups(steps, findings)
	analyzeTimers(record, steps, findings)
	analyzeGates(record, steps, findings)
	analyzeCancellation(record, steps, findings)
	const order: Record<string, number> = { proven: 0, likely: 1 }
	findings.items.sort((a, b) => order[a.strength] - order[b.strength])
	return { findings: findings.items, ledger }
}

/** Pages worth a fresh re-load for the timer probe (countdowns or stock claims seen). */
export function recheckTargets(record: JourneyRecord, max = 2): { url: string; stepIndex: number }[] {
	const out = new Map<string, number>()
	for (const s of record.steps) {
		const o = s.observation
		if (!o || (!o.timers.length && !o.stockClaims.length)) continue
		const url = stripHash(s.url)
		if (!out.has(url)) out.set(url, s.index)
	}
	return [...out].slice(0, max).map(([url, stepIndex]) => ({ url, stepIndex }))
}

export type { InstrumentId }
