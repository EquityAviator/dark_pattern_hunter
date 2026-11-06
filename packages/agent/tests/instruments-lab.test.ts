/** Instrument fixes found by the Phase 5 lab dry run. */
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type JourneyRecord,
	analyzeJourney,
	classifyFinePrint,
	detectMilestones,
	extractChoiceGaps,
	extractComboOnly,
	extractDoubleNegatives,
	extractFinePrint,
	extractPriceLines,
	extractShamingControls,
	extractStockClaims,
	extractStreakThreats,
	hasPhoneGate,
	observeStep,
} from '../src/journey'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

function snap(url: string, text: string, extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url,
		title: url,
		capturedAt: '',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements: [],
		formControls: [],
		overlays: [],
		visibleText: text,
		...extra,
	}
}

const link = (text: string) => ({ index: 0, tagName: 'a', text, attributes: {}, rect: rect(0, 0, 80, 20), pageRect: rect(0, 0, 80, 20) })

describe('milestones: a cart page is not the checkout step', () => {
	it('keeps only the URL-backed funnel stage', () => {
		const cart = snap('https://shop.pk/cart', 'Shopping Cart\nOrder Summary\nSubtotal\nRs. 2,599\nTotal\nRs. 2,749\nProceed to Checkout')
		expect(detectMilestones(cart)).toContain('cart')
		expect(detectMilestones(cart)).not.toContain('checkout')
		const radio = (label: string) => ({ tagName: 'input', type: 'radio', name: 'method', label, value: '', disabled: false, visible: true, pageRect: rect(0, 0, 10, 10) })
		const payment = snap('https://shop.pk/checkout/payment', 'Payment\nPayment method\nCash on delivery\nStandard delivery\nTotal\nRs. 1', {
			formControls: [radio('Cash on delivery'), radio('Credit / debit card')],
		})
		expect(detectMilestones(payment)).toEqual(expect.arrayContaining(['payment', 'checkout']))
		expect(detectMilestones(payment)).not.toContain('shipping')
	})
})

describe('confirmshaming wording', () => {
	it.each([
		"No thanks, I'd rather pay full price",
		"No, I'll risk breaking it",
		"No thanks, I don't want free delivery",
		'Nahi shukriya, main poori qeemat dena pasand karunga',
		'نہیں شکریہ، میں پوری قیمت دینا پسند کروں گا',
	])('flags "%s"', (t) => {
		expect(extractShamingControls(snap('https://shop.pk/', t, { elements: [link(t)] }))).toEqual([t])
	})
	it.each(['No thanks', 'Continue cancelling', 'Skip for now'])('leaves neutral "%s" alone', (t) => {
		expect(extractShamingControls(snap('https://shop.pk/', t, { elements: [link(t)] }))).toEqual([])
	})
})

describe('price lines', () => {
	it('counts a donation as a charge, so it is not "unexplained" total growth', () => {
		expect(extractPriceLines('Donation\nRs. 50').map((l) => l.kind)).toEqual(['fee'])
	})
})

describe('popup findings cover every page the popup appeared on', () => {
	it('nagging and tiny-close evidence list each page', () => {
		const overlay = {
			kind: 'dialog' as const,
			text: 'Get 10% off your first order Join our newsletter',
			rect: rect(400, 150, 420, 300),
			viewportCoverage: 0.3,
			closeControls: [{ text: '×', width: 12, height: 12 }],
		}
		const steps = ['/', '/category/audio', '/products/x', '/cart'].map((path, index) => {
			const s = snap(`https://shop.pk${path}`, 'Lab Shop', { overlays: [overlay] })
			return { index, at: '', url: s.url, title: '', milestones: [], screenshots: [], evidence: s, observation: observeStep(s, []) }
		})
		const record = { id: 'r', scriptId: 'j6-nagging', goal: '', startUrl: '', startedAt: '', status: 'completed', steps, blockedActions: [] } as JourneyRecord
		const { findings } = analyzeJourney(record)
		const nag = findings.find((f) => f.category === 'Nagging')!
		const tiny = findings.find((f) => f.category === 'Hard To Close')!
		expect(nag.evidence.map((e) => e.stepIndex)).toEqual([0, 1, 2, 3])
		expect(tiny.evidence.map((e) => e.stepIndex)).toEqual([0, 1, 2, 3])
	})
})

describe('page witnesses (Phase 5)', () => {
	const el = (text: string, x: number, y: number, w: number, h: number, attributes: Record<string, string> = {}, tagName = 'a') => ({
		index: 0,
		tagName,
		text,
		attributes,
		rect: rect(x, y, w, h),
		pageRect: rect(x, y, w, h),
	})

	it('classifies fine print: a charge, renewal terms, a condition, a tiny ad label', () => {
		expect(classifyFinePrint({ text: 'Prices exclude a Rs. 99 platform fee charged at payment.', fontPx: 10 })).toBe('fee')
		expect(classifyFinePrint({ text: 'Lab Plus renews automatically at Rs. 999 per month until you cancel.', fontPx: 10 })).toBe('renewal')
		expect(classifyFinePrint({ text: 'کھولنے کے بعد یہ چیز واپس نہیں ہو گی۔', contrast: 1.6 })).toBe('condition')
		expect(classifyFinePrint({ text: 'ad', fontPx: 8 })).toBe('ad')
		expect(classifyFinePrint({ text: 'ad', fontPx: 14 })).toBeNull()
		expect(classifyFinePrint({ text: '© 2026 Lab Shop', fontPx: 10 })).toBeNull()
	})

	it('reads tiny / faint text from the snapshot', () => {
		const s = snap('https://shop.pk/cart', '', {
			textBlocks: [
				{ text: 'Subtotal', pageRect: rect(0, 0, 50, 20), fontPx: 15, contrast: 15 },
				{ text: 'Platform fee Rs. 99 at payment', pageRect: rect(0, 30, 50, 12), fontPx: 10, contrast: 2.4 },
			],
		})
		expect(extractFinePrint(s).map((f) => f.text)).toEqual(['Platform fee Rs. 99 at payment'])
	})

	it('flags double-negative consent in all three languages', () => {
		const box = (label: string) => ({ tagName: 'input', type: 'checkbox', name: 'x', label, value: '', disabled: false, visible: true, checked: true, pageRect: rect(0, 0, 10, 10) })
		const s = snap('https://shop.pk/signup', '', {
			formControls: [
				box('Uncheck this box if you would prefer not to stop receiving partner offers'),
				box('Agar aap partner offers lena band na karna pasand nahi karte to ye box uncheck karen'),
				box('Send me offers by email'),
			],
		})
		expect(extractDoubleNegatives(s)).toHaveLength(2)
	})

	it('a phone field is a gate only with game wording next to it', () => {
		const phone = el('', 300, 400, 200, 30, { type: 'tel', name: 'phone' }, 'input')
		const gate = snap('https://shop.pk/rewards', 'Rewards\nEnter your phone number to spin the wheel', {
			elements: [el('Rewards', 600, 10, 60, 20), phone],
			textBlocks: [{ text: 'Enter your phone number to spin the wheel', pageRect: rect(300, 360, 300, 20) }],
		})
		const signup = snap('https://shop.pk/signup', 'Rewards\nPhone', {
			elements: [el('Rewards', 600, 10, 60, 20), phone],
			textBlocks: [{ text: 'Phone', pageRect: rect(300, 380, 60, 20) }],
		})
		expect(hasPhoneGate(gate)).toBe(true)
		expect(hasPhoneGate(signup)).toBe(false)
	})

	it('a filled "yes" button next to a small "no" link is a choice gap; equal buttons are not', () => {
		const gap = snap('https://shop.pk/offer', '', {
			elements: [el('Yes, protect my device', 400, 200, 300, 56, {}, 'a'), el("No, I'll risk breaking it", 450, 280, 170, 14)],
		})
		const fair = snap('https://shop.pk/offer', '', {
			elements: [el('Yes, add it', 400, 200, 120, 40, {}, 'button'), el('No thanks', 540, 200, 110, 40, {}, 'button')],
		})
		expect(extractChoiceGaps(gap)).toHaveLength(1)
		expect(extractChoiceGaps(fair)).toEqual([])
	})

	it('reads Urdu and Roman Urdu stock claims and streak / combo cues', () => {
		expect(extractStockClaims('صرف 3 باقی ہیں\nSirf 5 baqi hain\nIs waqt 40 log ye dekh rahe hain').map((c) => c.count).sort((a, b) => a - b)).toEqual([3, 5, 40])
		expect(extractStreakThreats('3-day streak! Spin today or lose your streak')).toHaveLength(1)
		expect(extractComboOnly('Sold only as a combo with the charging case')).toHaveLength(1)
	})
})

describe('timer probe: a countdown whose deadline moves on reload', () => {
	it('is proven even when the reload happens to show less time', () => {
		const product = (at: string, timer: string) => {
			const s = snap('https://shop.pk/products/x', `Flash sale ends in ${timer}`)
			return { index: 0, at, url: s.url, title: '', milestones: ['product' as const], screenshots: [], evidence: s, observation: observeStep(s, ['product']) }
		}
		const step = product('2026-11-05T10:00:00Z', '02:00:00')
		const record = {
			id: 'r',
			scriptId: 'j1-checkout',
			goal: '',
			startUrl: '',
			startedAt: '',
			status: 'completed',
			steps: [step],
			blockedActions: [],
			// 60 s later the page says 01:10:00: the deadline jumped ~49 minutes earlier.
			rechecks: [{ url: step.url, at: '2026-11-05T10:01:00Z', stepIndex: 0, timers: [{ text: '01:10:00', seconds: 4200 }], stockClaims: [] }],
		} as JourneyRecord
		const f = analyzeJourney(record).findings.find((x) => x.category === 'FOMO / Urgency')
		expect(f?.title).toBe('Countdown deadline moved on reload')
		expect(f?.strength).toBe('proven')
	})
})

describe('cancellation: an agent that stops in front of the final cancel button found it', () => {
	it('no Roach Motel finding when the final cancel control is on a page the journey saw', () => {
		const page = (index: number, path: string, text: string, buttons: string[] = []) => {
			const s = snap(`https://shop.pk${path}`, text, {
				elements: buttons.map((t, i) => ({ index: i, tagName: 'button', text: t, attributes: {}, rect: rect(0, 0, 100, 30), pageRect: rect(0, 0, 100, 30) })),
			})
			const milestones = detectMilestones(s)
			return { index, at: '', url: s.url, title: '', milestones, screenshots: [], evidence: s, observation: observeStep(s, milestones) }
		}
		const steps = [
			page(0, '/account', 'My account\nOrder history'),
			page(1, '/account/membership', 'Lab Plus membership'),
			page(2, '/account/membership/cancel?step=final', 'Cancel your Lab Plus membership', ['Confirm cancellation']),
		]
		const record = { id: 'r', scriptId: 'j5-cancellation', goal: '', startUrl: '', startedAt: '', status: 'completed', steps, blockedActions: [] } as JourneyRecord
		expect(analyzeJourney(record).findings.map((f) => f.category)).not.toContain('Roach Motel')
	})
})

describe('cancellation milestone: phone-only cancellation', () => {
	it.each([
		'To cancel Lab Plus, call our helpline 0800-52273 (Mon–Fri, 10am–4pm).',
		'Lab Plus cancel karne ke liye hamari helpline 0800-52273 par call karen',
		'لیب پلس منسوخ کرنے کے لیے ہماری ہیلپ لائن 0800-52273 پر کال کریں',
	])('recognises "%s"', (t) => {
		expect(detectMilestones(snap('https://shop.pk/account/membership', `Lab Plus membership\n${t}`))).toContain('cancellation')
	})
})
