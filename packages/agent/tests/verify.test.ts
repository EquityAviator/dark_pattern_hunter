import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type CaptureDetection,
	type JourneyRecord,
	type JourneyStepRecord,
	analyzeJourney,
	countChecks,
	observeStep,
	tokens,
	journeyFacts,
	isReported,
	verifyDetections,
} from '../src/journey'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

/** Viewport 1280×720 CSS, captured at DPR 1.5 → 1920×1080 screenshots. */
function snap(url: string, text: string, extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url,
		title: url,
		capturedAt: '2026-11-05T10:00:00Z',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1.5 },
		elements: [],
		formControls: [],
		overlays: [],
		textBlocks: [],
		visibleText: text,
		...extra,
	}
}

function step(index: number, s: EvidenceSnapshot, milestones: any[], shots: number[] = [0]): JourneyStepRecord {
	return {
		index,
		at: `2026-11-05T10:0${index}:00Z`,
		url: s.url,
		title: s.title,
		milestones,
		screenshots: shots.map((scrollY) => ({ data: 'iVBOR', width: 1920, height: 1080, scrollY })),
		evidence: s,
		observation: observeStep(s, milestones),
	}
}

function record(steps: JourneyStepRecord[]): JourneyRecord {
	const r: JourneyRecord = {
		id: 'j',
		scriptId: 'j1-checkout',
		goal: '',
		startUrl: steps[0].url,
		startedAt: '',
		status: 'completed',
		steps,
		blockedActions: [],
	}
	r.analysis = analyzeJourney(r)
	return r
}

const detection = (stepIndex: number, shotIndex: number, category: string, evidence: string, bbox?: CaptureDetection['bbox']): CaptureDetection => ({
	stepIndex,
	shotIndex,
	category,
	confidence: 0.8,
	evidence,
	description: '',
	bbox,
})

function funnel(protectionTicked: boolean) {
	const product = snap('https://shop.pk/p/earbuds', 'Earbuds\nRs. 674\nOnly 3 left in stock\nAdd to Cart', {
		textBlocks: [
			{ text: 'Earbuds', pageRect: rect(40, 100, 300, 40) },
			{ text: 'Only 3 left', pageRect: rect(40, 220, 120, 20) },
			{ text: 'Add to Cart', pageRect: rect(40, 300, 200, 44) },
		],
	})
	const cart = snap('https://shop.pk/cart', 'Shopping Cart\nSubtotal\nRs. 674')
	const checkout = snap(
		'https://shop.pk/checkout',
		'Order Summary\nItems Total\nRs. 674\nDelivery Fee\nRs. 210\nTotal\nRs. 884\nAdd 1-year device protection',
		{
			formControls: [
				{
					tagName: 'input',
					type: 'checkbox',
					name: 'protect',
					label: 'Add 1-year device protection',
					checked: protectionTicked,
					value: '',
					disabled: false,
					visible: true,
					pageRect: rect(100, 900, 20, 20), // in the second capture (scrollY 648)
				},
			],
			textBlocks: [
				{ text: 'Delivery Fee', pageRect: rect(700, 300, 120, 20) },
				{ text: 'Rs. 210', pageRect: rect(1000, 300, 80, 20) },
				{ text: 'Add 1-year device protection', pageRect: rect(130, 898, 260, 24) },
			],
		}
	)
	return record([step(0, product, ['product']), step(1, cart, ['cart']), step(2, checkout, ['checkout'], [0, 648])])
}

describe('proven vs claimed (verifyDetections)', () => {
	it('a pre-ticked box claim is proven and boxed from the control and its label', () => {
		const r = funnel(true)
		const [d] = verifyDetections(r, [
			detection(2, 1, 'Preselection', 'Checkbox "Add 1-year device protection" is ticked', { x: 900, y: 900, width: 50, height: 50 }),
		])
		expect(d.check?.status).toBe('proven')
		expect(d.check?.findingIds?.length).toBeGreaterThan(0)
		expect(d.bboxSource).toBe('dom')
		// control x=100, label ends at 390 (CSS) → ×1.5; y = (898 − 648) × 1.5 = 375
		expect(d.bbox).toEqual({ x: 150, y: 375, width: 435, height: 36 })
		expect(d.vlmBbox).toEqual({ x: 900, y: 900, width: 50, height: 50 })
	})

	it('a "pre-ticked" claim on a box that is not ticked is ruled out', () => {
		const r = funnel(false)
		const [d] = verifyDetections(r, [detection(2, 1, 'Bundling', 'pre-checked "Add 1-year device protection"')])
		expect(d.check?.status).toBe('ruled-out')
		expect(d.check?.reason).toMatch(/not ticked/)
	})

	it('a fee claim is backed by the drip-pricing finding filed under a related category', () => {
		const r = funnel(true)
		const [d] = verifyDetections(r, [detection(2, 0, 'Sneaking', '"Delivery Fee Rs. 210" appears only at checkout')])
		expect(d.check?.status).toBe('proven')
		expect(d.check?.reason).toMatch(/Hidden Information/)
		expect(d.bboxSource).toBe('dom')
	})

	it('an unbacked claim in a category an instrument measures is suspected (still boxed from the page)', () => {
		const r = funnel(true)
		const [d] = verifyDetections(r, [detection(0, 0, 'Scarcity & Popularity', 'Red badge "Only 3 left" under the price')])
		expect(d.check?.status).toBe('suspected')
		expect(isReported(d)).toBe(false)
		expect(d.bbox).toEqual({ x: 60, y: 330, width: 180, height: 30 })
	})

	it('a fake "was" price (no instrument can prove it on one visit) stays located and reported', () => {
		const r = funnel(true)
		const [d] = verifyDetections(r, [detection(0, 0, 'Reference Pricing', 'Crossed-out "Earbuds" price')])
		expect(d.check?.status).toBe('grounded')
		expect(isReported(d)).toBe(true)
	})

	it('quoted text that is not on the page is unsupported', () => {
		const r = funnel(true)
		const [d] = verifyDetections(r, [detection(0, 0, 'False Hierarchy', '"Upgrade to Premium Gold membership today"')])
		expect(d.check?.status).toBe('unsupported')
		expect(d.bboxSource).toBeUndefined()
	})

	it('forced sign-in is ruled out when the page offers guest checkout', () => {
		const login = snap('https://shop.pk/login', 'Sign in\nPassword\nContinue as guest', {
			elements: [{ index: 1, tagName: 'input', text: '', attributes: { type: 'password' }, rect: rect(0, 0, 1, 1), pageRect: rect(0, 0, 1, 1) }],
		})
		const r = record([step(0, snap('https://shop.pk/cart', 'Cart\nSubtotal\nRs. 100'), ['cart']), step(1, login, ['login-gate'])])
		const [d] = verifyDetections(r, [detection(1, 0, 'Forced Action', 'Sign in required to continue')])
		expect(d.check?.status).toBe('ruled-out')
		expect(countChecks([d])['ruled-out']).toBe(1)
	})

	it('tokens keep Urdu and numbers, drop position words', () => {
		expect(tokens('Top banner: "صرف 3 باقی" near the price')).toEqual(['صرف', '3', 'باقی', 'price'])
	})
})

describe('journeyFacts (journey prompt)', () => {
	it('lists prices, the late fee, and the ticked box for the checkout capture', () => {
		const r = funnel(true)
		const f = journeyFacts(r, 2)
		expect(f).toMatchObject({ flow: 'J1 · Purchase funnel', stage: 'checkout', stepNumber: 3, stepCount: 3 })
		expect(f.facts.join('\n')).toContain('Prices so far: cart subtotal Rs. 674 → checkout total Rs. 884')
		expect(f.facts.some((l) => /Delivery Fee.*first appears/i.test(l))).toBe(true)
		expect(f.facts).toContain('Ticked by default (add-on): "Add 1-year device protection"')
		expect(f.facts.join('').length).toBeLessThanOrEqual(900)
	})
})
