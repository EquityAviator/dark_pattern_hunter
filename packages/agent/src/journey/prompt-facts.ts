/**
 * Measured facts for the `journey` detection prompt — Dark Pattern Hunter (Phase 4).
 *
 * For one captured page, turns the instruments' readings (this page and the
 * pages before it) into a few short lines the vision model can use: prices
 * along the funnel, fees first shown here, boxes ticked by default, popups and
 * their close buttons, timers, stock claims and sign-in walls.
 *
 * The budget is small on purpose: journey captures often go to local models
 * with a 6K–8K context window, where every line costs reasoning room.
 * Structurally `JourneyPromptContext` from @darkpatternhunter/inference.
 */
import { getJourneyScript } from './scripts'
import type { JourneyRecord, LedgerRow, MilestoneId } from './types'

export interface JourneyFacts {
	flow: string
	stage: string
	stepNumber: number
	stepCount: number
	facts: string[]
}

const FUNNEL: readonly MilestoneId[] = ['product', 'cart', 'checkout', 'shipping', 'payment']
const MAX_FACTS = 8
const MAX_FACT_CHARS = 140
const MAX_TOTAL_CHARS = 900

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

function money(amount: number, currency?: string): string {
	const n = amount.toLocaleString('en-US', { maximumFractionDigits: 2 })
	return !currency || currency === 'PKR' ? `Rs. ${n}` : `${currency} ${n}`
}

function rowAmount(r: LedgerRow): string | undefined {
	if (r.total !== undefined) return `total ${money(r.total, r.currency)}`
	if (r.subtotal !== undefined) return `subtotal ${money(r.subtotal, r.currency)}`
	return undefined
}

function stageOf(milestones: readonly MilestoneId[]): string {
	let best: MilestoneId | undefined
	for (const m of milestones) if (FUNNEL.includes(m) && (!best || FUNNEL.indexOf(m) > FUNNEL.indexOf(best))) best = m
	return best ?? milestones[0] ?? 'page'
}

export function journeyFacts(record: JourneyRecord, stepIndex: number): JourneyFacts {
	const step = record.steps[stepIndex]
	const script = getJourneyScript(record.scriptId)
	const out: JourneyFacts = {
		flow: script?.title.split(' (')[0] ?? record.scriptId,
		stage: step ? stageOf(step.milestones) : 'page',
		stepNumber: stepIndex + 1,
		stepCount: record.steps.length,
		facts: [],
	}
	const o = step?.observation
	if (!step || !o) return out
	const facts: string[] = []

	// Prices along the funnel up to this page.
	const ledger = (record.analysis?.ledger ?? []).filter((r) => r.stepIndex <= stepIndex)
	const path = ledger.map((r) => {
		const a = rowAmount(r)
		return a ? `${r.stage} ${a}` : undefined
	}).filter(Boolean)
	if (path.length >= 2) facts.push(`Prices so far: ${path.join(' → ')}`)

	// Findings concluded on this page (fees first shown here, unexplained totals, …).
	for (const f of record.analysis?.findings ?? []) {
		if (!f.evidence.some((e) => e.stepIndex === stepIndex)) continue
		if (f.instrument === 'consent-defaults' || f.instrument === 'popup-registry') continue // listed below from the page itself
		facts.push(`${f.title} (${f.evidence.find((e) => e.stepIndex === stepIndex)?.text ?? ''})`)
	}

	for (const p of o.preselections) {
		const what = p.kind === 'paid-option' ? 'Selected by default (a cheaper option exists)' : `Ticked by default (${p.kind})`
		facts.push(`${what}: "${clip(p.label, 70)}"`)
	}
	for (const p of o.popups.slice(0, 2)) {
		const close =
			p.closeCount === 0 ? 'no close button' : p.smallestClose !== undefined ? `close button ${Math.round(p.smallestClose)}px` : 'has a close button'
		facts.push(`Popup covering ${Math.round(p.coverage * 100)}% (${close}): "${clip(p.text, 60)}"`)
	}
	for (const t of o.shamingControls.slice(0, 2)) facts.push(`Decline option reads: "${clip(t, 70)}"`)
	if (o.timers.length) facts.push(`Countdown on the page: ${o.timers.slice(0, 2).map((t) => t.text).join(', ')}`)
	if (o.stockClaims.length) facts.push(`Stock / popularity claim: ${o.stockClaims.slice(0, 2).map((c) => `"${c.text}"`).join(', ')}`)
	if (o.passwordField) facts.push(o.guestOption ? 'Sign-in form, with a guest option' : 'Sign-in form, no guest option on the page')
	if (o.cartLines !== undefined && record.scriptId === 'j1-checkout') facts.push(`Cart lines: ${o.cartLines} (the journey added 1 item)`)

	let total = 0
	for (const f of facts.slice(0, MAX_FACTS)) {
		const line = clip(f, MAX_FACT_CHARS)
		if (total + line.length > MAX_TOTAL_CHARS) break
		total += line.length
		out.facts.push(line)
	}
	return out
}
