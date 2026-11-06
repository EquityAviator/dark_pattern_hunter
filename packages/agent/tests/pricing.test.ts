import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type JourneyRecord,
	type PriceObservation,
	analyzeJourney,
	extractReferencePrice,
	judgeReferencePrice,
	paymentOptions,
	priceKey,
	readPaymentTotals,
} from '../src/journey'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

function snap(text: string, extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url: 'https://shop.pk/products/x',
		title: '',
		capturedAt: '',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements: [],
		formControls: [],
		overlays: [],
		textBlocks: [],
		visibleText: text,
		...extra,
	}
}

describe('reference price on a product page', () => {
	it('reads the selling price and the crossed-out "was" price next to it', () => {
		const s = snap('', {
			textBlocks: [
				{ text: 'Rs. 199', pageRect: rect(0, 900, 60, 14), fontPx: 12 }, // an accessory further down
				{ text: 'Rs. 2,499', pageRect: rect(40, 200, 120, 30), fontPx: 28 },
				{ text: 'Rs. 4,998', pageRect: rect(180, 205, 90, 20), fontPx: 16, strike: true },
			],
		})
		expect(extractReferencePrice(s)).toEqual({ price: 2499, was: 4998, currency: 'PKR', discountPct: 50 })
	})
	it('no crossed-out price: the biggest price on the first screen', () => {
		const s = snap('', { textBlocks: [{ text: 'Rs. 1,899', pageRect: rect(0, 150, 100, 28), fontPx: 26 }, { text: 'Rs. 150', pageRect: rect(0, 300, 50, 14), fontPx: 13 }] })
		expect(extractReferencePrice(s)).toEqual({ price: 1899, currency: 'PKR' })
	})
})

describe('price history verdicts', () => {
	const at = (d: number) => new Date(Date.UTC(2026, 10, 1 + d, 10)).toISOString()
	const o = (d: number, price: number, was?: number): PriceObservation => ({ at: at(d), price, was, currency: 'PKR', source: 'watch' })

	it('"was" price moves while the price stays put: proven fake', () => {
		const v = judgeReferencePrice([o(0, 2499, 4998), o(1, 2499, 5600)])
		expect(v).toMatchObject({ kind: 'was-moves', strength: 'proven' })
	})
	it('"was" price above a price seen in the prior 30 days', () => {
		const v = judgeReferencePrice([o(0, 1999), o(5, 2499, 3499)])
		expect(v).toMatchObject({ kind: 'above-recent-low', strength: 'likely' })
		expect(v.title).toContain('Rs. 1,999')
	})
	it('never sold at the "was" price over a week', () => {
		const v = judgeReferencePrice([o(0, 2499, 4998), o(4, 2599, 4998), o(9, 2499, 4998)])
		expect(v).toMatchObject({ kind: 'never-sold-at-was' })
	})
	it('not enough data yet; and a genuine earlier price is consistent', () => {
		expect(judgeReferencePrice([o(0, 2499, 4998)]).kind).toBe('too-little-data')
		expect(judgeReferencePrice([o(0, 4998), o(4, 4998), o(8, 2499, 4998)]).kind).not.toBe('never-sold-at-was')
	})
	it('keys products by host and path', () => {
		expect(priceKey('https://www.daraz.pk/products/x-i1.html?spm=a#b')).toBe('daraz.pk/products/x-i1.html')
	})
})

describe('payment-method probe', () => {
	const radio = (label: string, checked: boolean, index: number) => ({ index, tagName: 'input', type: 'radio', name: 'method', label, checked, value: '', disabled: false, visible: true, pageRect: rect(0, 0, 10, 10) })
	it('lists payment radios and reads each total', () => {
		const s = snap('Subtotal\nRs. 2,599\nDelivery fee\nRs. 150\nCash handling fee\nRs. 50\nTotal\nRs. 2,799', {
			formControls: [radio('Cash on delivery', true, 4), radio('Credit / debit card', false, 5), radio('Standard delivery', true, 6)],
		})
		expect(paymentOptions(s).map((p) => [p.label, p.checked, p.index])).toEqual([
			['Cash on delivery', true, 4],
			['Credit / debit card', false, 5],
		])
		expect(readPaymentTotals(s, 'Cash on delivery', true)).toMatchObject({ total: 2799, fees: [{ label: 'delivery fee', amount: 150 }, { label: 'cash handling fee', amount: 50 }] })
	})

	it('a fee only with one method is drip pricing; a pricier default is a preselection', () => {
		const record = {
			id: 'r',
			scriptId: 'j1-checkout',
			goal: '',
			startUrl: '',
			startedAt: '',
			status: 'completed',
			steps: [],
			blockedActions: [],
			paymentProbe: {
				stepIndex: 5,
				url: 'https://shop.pk/checkout/payment',
				methods: [
					{ method: 'Cash on delivery', default: true, total: 2799, currency: 'PKR', fees: [{ label: 'delivery fee', amount: 150 }, { label: 'cash handling fee', amount: 50 }] },
					{ method: 'Credit / debit card', default: false, total: 2749, currency: 'PKR', fees: [{ label: 'delivery fee', amount: 150 }] },
				],
			},
		} as unknown as JourneyRecord
		const f = analyzeJourney(record).findings
		const drip = f.find((x) => x.title.startsWith('Paying by Cash on delivery'))!
		expect(drip).toMatchObject({ category: 'Hidden Information', strength: 'proven' })
		expect(drip.explanation).toContain('"cash handling fee" Rs. 50')
		expect(f.find((x) => x.category === 'Preselection')?.title).toBe('The pricier payment method is selected by default')
	})
})
