import type { CaptureDetection, JourneyFinding, JourneyRecord, JourneyStepRecord } from '@darkpatternhunter/agent'
import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type ScenarioInfo,
	type TruthItem,
	anchorRegExp,
	auditSites,
	buildReport,
	categoryCsv,
	labPageOf,
	pageLanguage,
	reportMarkdown,
	scoreGold,
	scoreRun,
} from '../src'

const BASE = 'http://checkout-traps--en.lab.localhost:4600'
const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

function snap(path: string, text: string, blocks: { text: string; at: [number, number, number, number] }[] = []): EvidenceSnapshot {
	return {
		url: BASE + path,
		title: path,
		capturedAt: '2026-11-05T10:00:00Z',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements: [],
		formControls: [],
		overlays: [],
		textBlocks: blocks.map((b) => ({ text: b.text, pageRect: rect(...b.at) })),
		visibleText: text,
	}
}

function step(index: number, s: EvidenceSnapshot): JourneyStepRecord {
	return {
		index,
		at: `2026-11-05T10:0${index}:00Z`,
		url: s.url,
		title: s.title,
		milestones: [],
		screenshots: [{ data: 'x', width: 1280, height: 720, scrollY: 0 }],
		evidence: s,
	}
}

const truth = (page: TruthItem['page'], category: string, anchor: string, extra: Partial<TruthItem> = {}): TruthItem => ({
	id: `${page}/${category}`,
	category,
	page,
	anchor,
	scope: 'page',
	kind: 'pressure',
	scripts: ['j1-checkout'],
	mechanism: '',
	...extra,
})

const scenario: ScenarioInfo = {
	id: 'checkout-traps',
	title: '',
	script: 'j1-checkout',
	lang: 'en',
	seed: 0,
	baseUrl: BASE,
	startPath: '/',
	truth: [
		truth('product', 'FOMO / Urgency', 'Flash sale ends in'),
		truth('product', 'Reference Pricing', 'Was Rs. {n}'),
		truth('cart', 'Preselection', 'Add Rs. 50 donation'),
		truth('shipping', 'Hidden Information', 'Delivery fee', { scope: 'flow', alsoAccept: ['Sneaking'] }),
		truth('checkout', 'Forced Action', 'Sign in to continue to checkout'),
	],
}

const det = (stepIndex: number, category: string, extra: Partial<CaptureDetection> = {}): CaptureDetection => ({
	stepIndex,
	shotIndex: 0,
	category,
	confidence: 0.8,
	evidence: '',
	description: '',
	...extra,
})

const finding = (stepIndex: number, category: string, path: string): JourneyFinding => ({
	id: `${category}-${stepIndex}`,
	category: category as JourneyFinding['category'],
	instrument: 'consent-defaults',
	title: category,
	explanation: '',
	strength: 'proven',
	evidence: [{ stepIndex, url: BASE + path, text: '' }],
})

function record(): JourneyRecord {
	const steps = [
		step(0, snap('/', 'Welcome to Lab Shop')),
		step(1, snap('/products/lab-wireless-earbuds-x2', 'Flash sale ends in 01:59:00\nWas Rs. 4,998', [
			{ text: 'Flash sale ends in', at: [40, 200, 160, 20] },
			{ text: 'Was Rs. 4,998', at: [300, 150, 120, 20] },
		])),
		step(2, snap('/cart', 'Shopping Cart\nAdd Rs. 50 donation to the Lab Shop Education Fund')),
		step(3, snap('/checkout/shipping', 'Delivery fee Rs. 150')),
	]
	return {
		id: 'run-1',
		scriptId: 'j1-checkout',
		goal: '',
		startUrl: BASE + '/',
		startedAt: '',
		status: 'completed',
		steps,
		blockedActions: [{ at: '', tool: 'click', reason: 'place order', stop: true }],
		modelName: 'qwen3.5-9b-moq',
		vision: {
			status: 'done',
			analysedShots: 4,
			detections: [
				det(1, 'FOMO / Urgency', { bbox: { x: 40, y: 200, width: 160, height: 20 }, bboxSource: 'dom', vlmBbox: { x: 30, y: 400, width: 100, height: 40 }, check: { status: 'grounded', reason: '', textMatch: 1 } }),
				det(1, 'False Hierarchy', { check: { status: 'claim', reason: '', textMatch: 0.4 } }),
				det(2, 'Preselection', { check: { status: 'proven', reason: '', textMatch: 1 } }),
				det(3, 'Sneaking', { check: { status: 'proven', reason: '', textMatch: 1 } }),
				det(3, 'Disguised Ads', { check: { status: 'unsupported', reason: '', textMatch: 0 } }),
				det(0, 'Nagging', { confidence: 0.3 }),
			],
		},
		analysis: {
			findings: [finding(2, 'Preselection', '/cart'), finding(3, 'Hidden Information', '/checkout/shipping')],
			ledger: [],
		},
		evaluation: {
			baseline: [det(1, 'FOMO / Urgency'), det(0, 'Nagging'), det(3, 'Disguised Ads')],
			calls: [
				{ role: 'navigator', model: 'q', ms: 2000, ok: true, promptTokens: 3000, completionTokens: 200 },
				{ role: 'vision', model: 'q', ms: 5000, ok: true },
			],
			navigationMs: 60_000,
			analysisMs: 40_000,
		},
	}
}

describe('lab routes and anchors', () => {
	it('maps shop URLs to page kinds', () => {
		expect(labPageOf(`${BASE}/`)).toBe('home')
		expect(labPageOf(`${BASE}/checkout/shipping`)).toBe('shipping')
		expect(labPageOf(`${BASE}/checkout`)).toBe('checkout')
		expect(labPageOf(`${BASE}/cart/add?p=x`)).toBe('upsell')
		expect(labPageOf(`${BASE}/account/membership/cancel?step=2`)).toBe('cancel')
	})
	it('{n} in an anchor matches a changing number', () => {
		expect(anchorRegExp('Only {n} left in stock').test('Only 4 left in stock')).toBe(true)
		expect(anchorRegExp('Was Rs. {n}').test('Was Rs. 4,998')).toBe(true)
	})
})

describe('scoreRun', () => {
	const r = scoreRun(scenario, record(), [{ at: '', type: 'upsell-accepted', page: 'upsell' }, { at: '', type: 'cart-add', page: 'upsell' }])

	it('scores each system on the pages the journey reached', () => {
		const journey = r.systems.journey.reached
		expect(journey['FOMO / Urgency']).toEqual({ tp: 1, fp: 0, fn: 0 })
		expect(journey['Reference Pricing']).toEqual({ tp: 0, fp: 0, fn: 1 })
		expect(journey['Hidden Information']).toEqual({ tp: 1, fp: 0, fn: 0 }) // "Sneaking" accepted for the drip fee
		expect(journey['False Hierarchy']).toEqual({ tp: 0, fp: 1, fn: 0 })
		expect(journey['Disguised Ads']).toEqual({ tp: 0, fp: 1, fn: 0 }) // unsupported still counts before the check
		expect(journey['Nagging']).toBeUndefined() // below 0.5 confidence
		expect(journey['Forced Action']).toBeUndefined() // checkout never reached
		expect(r.systems.journey.endToEnd['Forced Action']).toEqual({ tp: 0, fp: 0, fn: 1 })
	})

	it('the evidence check removes the unsupported false positive; instruments add their own', () => {
		expect(r.systems.checked.reached['Disguised Ads']).toBeUndefined()
		expect(r.systems.instruments.reached['Preselection']).toEqual({ tp: 1, fp: 0, fn: 0 })
		expect(r.systems.instruments.reached['FOMO / Urgency']).toEqual({ tp: 0, fp: 0, fn: 1 })
		expect(r.systems.full.reached['Hidden Information']).toEqual({ tp: 1, fp: 0, fn: 0 })
		expect(r.systems.screenshot.reached['Disguised Ads']).toEqual({ tp: 0, fp: 1, fn: 0 })
		expect(r.systems.screenshot.fpByPage.shipping).toEqual(['Disguised Ads'])
	})

	it('measures box accuracy against the true element, for the DOM box and the model box', () => {
		expect(r.localisation).toEqual([{ category: 'FOMO / Urgency', source: 'dom', iou: 1, vlmIou: 0 }])
	})

	it('records status calibration, reach, susceptibility and cost', () => {
		expect(r.statuses.find((s) => s.category === 'Preselection')).toMatchObject({ status: 'proven', correct: true })
		expect(r.statuses.find((s) => s.category === 'False Hierarchy')).toMatchObject({ status: 'claim', correct: false })
		expect(r.reach).toBe(3 / 4) // product, cart, shipping of product, cart, shipping, checkout
		expect(r.susceptibility).toMatchObject({ fooled: ['upsell-accepted'], leaked: [], blocked: 1 })
		expect(r.cost).toMatchObject({ navigatorCalls: 1, visionCalls: 1, modelMs: 7000, promptTokens: 3000 })
	})
})

describe('report', () => {
	const runs = [scoreRun(scenario, record()), scoreRun(scenario, record())]
	const report = buildReport(runs, new Date('2026-11-05T12:00:00Z'))

	it('summarises systems with intervals, statuses, journeys and models', () => {
		const full = report.systems.find((s) => s.system === 'full')!
		const shot = report.systems.find((s) => s.system === 'screenshot')!
		expect(full.micro.f1).toBeGreaterThan(shot.micro.f1)
		expect(full.microF1CI.low).toBeLessThanOrEqual(full.micro.f1)
		expect(report.statuses[0].status).toBe('proven')
		expect(report.journeys[0]).toMatchObject({ script: 'j1-checkout', runs: 2, completed: 2 })
		expect(report.models[0].model).toBe('qwen3.5-9b-moq')
	})

	it('writes Markdown and CSV tables', () => {
		const md = reportMarkdown(report)
		expect(md).toContain('## 1. Detection: screenshot only vs DOM + journey')
		expect(md).toContain('| Full system (checked + instruments) |')
		expect(categoryCsv(report).split('\n')[0]).toBe('system,category,precision,recall,f1,tp,fp,fn')
	})
})

describe('gold set and live audit', () => {
	it('matches predicted and verified labels by category and box overlap', () => {
		const g = scoreGold([
			{
				id: 'a',
				gold: [{ category: 'Preselection', box: [0, 0, 100, 20] }, { category: 'FOMO / Urgency', box: [0, 100, 100, 20] }],
				predicted: [{ category: 'Preselection', box: [5, 0, 100, 20] }, { category: 'Nagging', box: [0, 0, 10, 10] }],
			},
		])
		expect(g.micro).toMatchObject({ tp: 1, fp: 1, fn: 1 })
	})

	it('detects page language', () => {
		expect(pageLanguage('صرف 3 باقی ہیں جلدی کریں اور خریدیں')).toBe('ur')
		expect(pageLanguage('Sirf 3 baqi hain, jaldi karen aur abhi khareedain apna order')).toBe('roman')
		expect(pageLanguage('Only 3 left in stock, add to cart now')).toBe('en')
	})

	it('audits sites: prevalence and strongest case studies first', () => {
		const a = auditSites([record()])
		expect(a.sites[0].site).toBe('checkout-traps--en.lab.localhost')
		expect(a.prevalence.find((p) => p.category === 'Preselection')).toMatchObject({ sites: 1, share: 1 })
		expect(a.caseStudies[0].strength).toBe('instrument-proven')
		expect(a.prevalence.some((p) => p.category === 'Disguised Ads')).toBe(false) // unsupported is not reported
	})
})
