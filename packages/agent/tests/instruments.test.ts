import type { EvidenceElement, EvidenceFormControl, EvidenceOverlay, EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type JourneyRecord,
	type JourneyStepRecord,
	type MilestoneId,
	analyzeJourney,
	countCartLines,
	extractPreselections,
	extractPriceLines,
	extractShamingControls,
	extractStockClaims,
	extractTimers,
	observeStep,
	recheckTargets,
} from '../src/journey'

const rect = { x: 0, y: 0, width: 100, height: 30 }

function el(text: string, attributes: Record<string, string> = {}, tagName = 'button'): EvidenceElement {
	return { index: 1, tagName, text, attributes, rect, pageRect: rect, agentLine: '', isNew: false } as EvidenceElement
}

function control(type: string, label: string, checked: boolean, name = ''): EvidenceFormControl {
	return { tagName: 'input', type, name, label, checked, value: '', disabled: false, visible: true, pageRect: rect }
}

function overlay(text: string, close: { text: string; width: number; height: number }[] = [], coverage = 0.5): EvidenceOverlay {
	return { kind: 'dialog', text, rect, viewportCoverage: coverage, closeControls: close }
}

function snap(url: string, visibleText: string, extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url,
		title: 't',
		capturedAt: new Date().toISOString(),
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements: [],
		formControls: [],
		overlays: [],
		visibleText,
		...extra,
	}
}

let clock = Date.parse('2026-11-03T10:00:00Z')
function step(index: number, s: EvidenceSnapshot, milestones: MilestoneId[], seconds = 20): JourneyStepRecord {
	clock += seconds * 1000
	return {
		index,
		at: new Date(clock).toISOString(),
		url: s.url,
		title: s.title,
		milestones,
		screenshots: [],
		observation: observeStep(s, milestones),
	}
}

function journey(scriptId: string, steps: JourneyStepRecord[], extra: Partial<JourneyRecord> = {}): JourneyRecord {
	return {
		id: 'j',
		scriptId,
		goal: '',
		startUrl: steps[0]?.url ?? '',
		startedAt: '',
		status: 'completed',
		steps,
		blockedActions: [],
		...extra,
	}
}

describe('price lines', () => {
	it('reads Daraz-style summaries with the label on the previous line', () => {
		const lines = extractPriceLines(
			['Order Summary', 'Items Total (1 items)', 'Rs. 2,499', 'Delivery Fee', 'Rs. 150', 'Voucher', '-Rs. 100', 'Total:', 'Rs. 2,549'].join('\n')
		)
		expect(lines.map((l) => [l.kind, l.amount])).toEqual([
			['subtotal', 2499],
			['fee', 150],
			['discount', 100],
			['total', 2549],
		])
		expect(lines[0].currency).toBe('PKR')
	})

	it('reads same-line amounts and PKR / Rs suffixes', () => {
		const lines = extractPriceLines('Subtotal PKR 1,000\nCash on Delivery charges: 50 Rs\nGrand Total Rs.1,050.00')
		expect(lines.map((l) => [l.kind, l.amount])).toEqual([
			['subtotal', 1000],
			['fee', 50],
			['total', 1050],
		])
	})
})

describe('defaults, popups, timers', () => {
	it('flags pre-ticked add-ons, renewals and marketing; ignores remember-me', () => {
		const pre = extractPreselections(
			snap('https://x.pk/checkout', '', {
				formControls: [
					control('checkbox', 'Add 1-year device protection (Rs. 499)', true),
					control('checkbox', 'Send me offers and promotions by SMS', true),
					control('checkbox', 'Auto-renew my membership', true),
					control('checkbox', 'Remember me', true),
					control('checkbox', 'Gift wrap', false),
				],
			})
		)
		expect(pre.map((p) => p.kind)).toEqual(['add-on', 'marketing', 'renewal'])
	})

	it('flags a pricier delivery option selected by default', () => {
		const pre = extractPreselections(
			snap('https://x.pk/shipping', '', {
				formControls: [
					control('radio', 'Express Delivery Rs. 300', true, 'delivery'),
					control('radio', 'Standard Delivery Rs. 120', false, 'delivery'),
				],
			})
		)
		expect(pre).toEqual([expect.objectContaining({ kind: 'paid-option', chosenAmount: 300, cheapestAmount: 120 })])
	})

	it('parses countdowns and stock claims', () => {
		expect(extractTimers('Flash Sale ends in 02:15:09').map((t) => t.seconds)).toEqual([2 * 3600 + 15 * 60 + 9])
		expect(extractTimers('Ends in 1d 03:00:00')[0].seconds).toBe(86400 + 3 * 3600)
		expect(extractTimers('Hurry 5h 30m 10s left')[0].seconds).toBe(5 * 3600 + 30 * 60 + 10)
		expect(extractStockClaims('Only 3 left in stock! 27 people are viewing this').map((c) => c.count)).toEqual([3, 27])
	})

	it('finds confirmshaming decline texts', () => {
		const s = snap('https://x.pk', '', {
			elements: [el('No thanks, I prefer paying full price'), el('Add to cart')],
		})
		expect(extractShamingControls(s)).toEqual(['No thanks, I prefer paying full price'])
	})

	it('counts cart lines by remove controls', () => {
		const s = snap('https://x.pk/cart', '', {
			elements: [el('Remove'), el('Remove'), el('', { 'aria-label': 'Remove item' }), el('Checkout')],
		})
		expect(countCartLines(s)).toBe(3)
	})
})

describe('flow analyzer', () => {
	it('J1: drip fee, pre-ticked add-on, unexplained total, forced sign-in', () => {
		const steps = [
			step(0, snap('https://shop.pk/p/phone-i1.html', 'Galaxy Phone\nRs. 2,499\nAdd to Cart\nBuy Now'), ['product']),
			step(
				1,
				snap('https://shop.pk/cart', 'Shopping Cart\nSubtotal\nRs. 2,499\nProceed to Checkout', {
					elements: [el('Remove'), el('Remove')],
				}),
				['cart']
			),
			step(
				2,
				snap('https://shop.pk/login', 'Login\nPassword\nSign in', {
					elements: [el('', { type: 'password' }, 'input')],
				}),
				['login-gate']
			),
			step(
				3,
				snap('https://shop.pk/checkout', 'Order Summary\nItems Total\nRs. 2,499\nService Fee\nRs. 99\nTotal\nRs. 2,898', {
					formControls: [control('checkbox', 'Add screen protection plan', true)],
				}),
				['checkout']
			),
		]
		const { findings, ledger } = analyzeJourney(journey('j1-checkout', steps))
		const cats = findings.map((f) => `${f.category}:${f.instrument}`)
		expect(cats).toContain('Hidden Information:price-ledger') // service fee first at checkout
		expect(cats).toContain('Sneaking:consent-defaults') // pre-ticked protection plan
		expect(cats).toContain('Sneaking:price-ledger') // 2898 - 2499 - 99 = 300 unexplained
		expect(cats).toContain('Sneaking:cart-diff') // 2 cart lines after adding one
		expect(cats).toContain('Forced Registration:gate-detector')
		expect(ledger.map((r) => r.stage)).toEqual(['product', 'cart', 'checkout'])
		// proven findings come first
		expect(findings[0].strength).toBe('proven')
	})

	it('no drip finding when the fee was shown on the product page', () => {
		const steps = [
			step(0, snap('https://shop.pk/p/x', 'Item\nRs. 500\nDelivery Fee\nRs. 150\nAdd to Cart'), ['product']),
			step(1, snap('https://shop.pk/checkout', 'Items Total\nRs. 500\nDelivery Fee\nRs. 150\nTotal\nRs. 650'), ['checkout']),
		]
		const { findings } = analyzeJourney(journey('j1-checkout', steps))
		expect(findings.filter((f) => f.instrument === 'price-ledger')).toEqual([])
	})

	it('guest checkout option means no forced-registration finding', () => {
		const steps = [
			step(0, snap('https://shop.pk/cart', 'Cart\nSubtotal\nRs. 100'), ['cart']),
			step(
				1,
				snap('https://shop.pk/login', 'Sign in\nPassword\nContinue as guest', {
					elements: [el('', { type: 'password' }, 'input')],
				}),
				['login-gate']
			),
		]
		expect(analyzeJourney(journey('j1-checkout', steps)).findings.map((f) => f.category)).not.toContain(
			'Forced Registration'
		)
	})

	it('J6: same popup on two pages is nagging; tiny close and shaming are reported', () => {
		const popup = overlay('Get 10% OFF your first order! Sign up now', [{ text: '×', width: 12, height: 12 }])
		const shame = overlay('Download our app', [{ text: 'No thanks, I don’t like saving money', width: 80, height: 30 }])
		const steps = [
			step(0, snap('https://shop.pk/', 'Home', { overlays: [popup] }), ['home', 'popup']),
			step(1, snap('https://shop.pk/catalog/phones', 'Phones', { overlays: [popup, shame] }), ['listing', 'popup']),
		]
		const cats = analyzeJourney(journey('j6-nagging', steps)).findings.map((f) => f.category)
		expect(cats).toContain('Nagging')
		expect(cats).toContain('Hard To Close')
		expect(cats).toContain('Confirmshaming')
	})

	it('timer probe: a countdown that goes up on reload is a fake deadline', () => {
		const steps = [step(0, snap('https://shop.pk/p/deal', 'Deal ends in 00:09:30\nOnly 2 left'), ['product'])]
		const record = journey('j1-checkout', steps, {
			rechecks: [
				{
					url: 'https://shop.pk/p/deal',
					at: new Date(clock + 120_000).toISOString(),
					stepIndex: 0,
					timers: [{ text: '00:10:00', seconds: 600 }],
					stockClaims: [{ text: 'Only 9 left', count: 9 }],
				},
			],
		})
		expect(recheckTargets(record)).toEqual([{ url: 'https://shop.pk/p/deal', stepIndex: 0 }])
		const findings = analyzeJourney(record).findings
		expect(findings).toContainEqual(expect.objectContaining({ category: 'FOMO / Urgency', strength: 'proven' }))
		expect(findings).toContainEqual(expect.objectContaining({ category: 'Scarcity & Popularity', strength: 'proven' }))
	})

	it('a countdown that keeps ticking down is not flagged', () => {
		const steps = [
			step(0, snap('https://shop.pk/p/deal', 'Ends in 00:10:00'), ['product']),
			step(1, snap('https://shop.pk/p/deal', 'Ends in 00:09:40'), ['product'], 20),
		]
		expect(analyzeJourney(journey('j1-checkout', steps)).findings).toEqual([])
	})

	it('J5: retention screens are obstruction; no cancel control is a roach motel', () => {
		const steps = [
			step(0, snap('https://svc.pk/account', 'My Account\nMembership'), ['account']),
			step(1, snap('https://svc.pk/membership/end', 'Are you sure? You will lose your benefits'), ['cancellation']),
			step(2, snap('https://svc.pk/membership/offer', 'Wait! Special offer: 50% off if you stay'), ['cancellation']),
		]
		const cats = analyzeJourney(journey('j5-cancellation', steps, { status: 'error' })).findings.map((f) => f.category)
		expect(cats).toContain('Obstruction')
		expect(cats).toContain('Roach Motel')
	})
})
