import type { EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import {
	type JourneyRecord,
	type JourneyStepRecord,
	analyzeJourney,
	journeyToDatasetEntries,
	observeStep,
	verifyDetections,
} from '../src/journey'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })

/** Viewport 1280×720 CSS, captured at DPR 1.5 → 1920×1080 screenshots. */
function snap(url: string, text: string, extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url,
		title: url,
		capturedAt: '2026-11-04T10:00:00Z',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1.5 },
		elements: [],
		formControls: [],
		overlays: [],
		visibleText: text,
		...extra,
	}
}

function step(index: number, s: EvidenceSnapshot, milestones: any[], shots: number[] = [0]): JourneyStepRecord {
	return {
		index,
		at: `2026-11-04T10:0${index}:00Z`,
		url: s.url,
		title: s.title,
		milestones,
		action: index ? { tool: 'click_element_by_index', input: { index: index + 3 } } : undefined,
		screenshots: shots.map((scrollY) => ({ data: 'iVBOR', width: 1920, height: 1080, scrollY })),
		evidence: s,
		observation: observeStep(s, milestones),
	}
}

function buildRecord(): JourneyRecord {
	const product = snap('https://www.daraz.pk/products/earbuds-i1.html', 'Earbuds\nRs. 674\nAdd to Cart')
	const cart = snap('https://cart.daraz.pk/cart', 'Shopping Cart\nSubtotal\nRs. 674\nProceed to Checkout')
	const checkout = snap(
		'https://checkout.daraz.pk/shipping',
		'Order Summary\nItems Total\nRs. 674\nDelivery Fee\nRs. 210\nTotal\nRs. 884',
		{
			formControls: [
				{
					tagName: 'input',
					type: 'checkbox',
					name: 'protect',
					label: 'Add 1-year device protection',
					checked: true,
					value: '',
					disabled: false,
					visible: true,
					pageRect: rect(100, 900, 20, 20), // second viewport (scrollY 648)
				},
			],
			overlays: [
				{
					kind: 'dialog',
					text: 'Download the app for 10% off',
					rect: rect(440, 160, 400, 300),
					viewportCoverage: 0.3,
					closeControls: [{ text: '×', width: 10, height: 10 }],
				},
			],
		}
	)
	const steps = [
		step(0, product, ['product']),
		step(1, cart, ['cart']),
		step(2, checkout, ['checkout'], [0, 648]),
	]
	const record: JourneyRecord = {
		id: 'journey-1',
		scriptId: 'j1-checkout',
		goal: '',
		startUrl: product.url,
		startedAt: '',
		status: 'completed',
		steps,
		blockedActions: [],
		modelName: 'qwen3.5-9b-moq',
		vision: {
			status: 'done',
			analysedShots: 4,
			detections: [
				{ stepIndex: 0, shotIndex: 0, category: 'Reference Pricing', confidence: 0.9, evidence: 'Rs. 3,500 struck', description: 'd', bbox: { x: 540, y: 700, width: 200, height: 60 } },
				{ stepIndex: 0, shotIndex: 0, category: 'Nagging', confidence: 0.3, evidence: 'low', description: 'd', bbox: { x: 1, y: 1, width: 5, height: 5 } },
			],
		},
	}
	return { ...record, analysis: analyzeJourney(record) }
}

describe('journeyToDatasetEntries', () => {
	const record = buildRecord()
	const entries = journeyToDatasetEntries(record, { siteName: (u) => (u.includes('daraz.pk') ? 'daraz.pk' : null) })

	it('one entry per captured page, one training image per screenshot', () => {
		expect(entries.map((e) => e.id)).toEqual(['journey-1-step0', 'journey-1-step1', 'journey-1-step2'])
		expect(entries[2].viewport_screenshots).toHaveLength(2)
		expect(entries[2].viewport_screenshots[1]).toMatchObject({ scrollY: 648, devicePixelRatio: 1.5, phase: 'scan' })
		expect(entries[0].metadata.researchContext).toMatchObject({ siteName: 'daraz.pk', analysisVersion: 'journey-v2' })
	})

	it('vision detections become labels; low confidence is dropped', () => {
		expect(entries[0].auto_labels).toEqual([
			expect.objectContaining({ category: 'Reference Pricing', bboxSource: 'vlm', bbox: [540, 700, 200, 60], viewportIndex: 0 }),
		])
		expect(entries[0].status).toBe('auto')
	})

	it('a pre-ticked add-on is boxed from the DOM in the screenshot that shows it', () => {
		const label = entries[2].auto_labels.find((l) => l.category === 'Preselection' && l.bboxSource === 'dom')!
		expect(label.viewportIndex).toBe(1) // page y 900 is in the viewport scrolled to 648
		expect(label.bbox).toEqual([150, Math.round((900 - 648) * 1.5), 30, 30]) // CSS → screenshot px (×1.5)
		expect(entries[2].viewport_screenshots[1].patterns).toContain(label)
	})

	it('a popup with a tiny close button is boxed in the capture taken at the snapshot scroll', () => {
		const label = entries[2].auto_labels.find((l) => l.category === 'Hard To Close')!
		expect(label).toMatchObject({ viewportIndex: 0, bboxSource: 'dom', bbox: [660, 240, 600, 450] })
	})

	it('multi-page findings travel as flow findings on the page that concluded them', () => {
		const flow = entries[2].journey.flowFindings.map((f) => f.category)
		expect(flow).toContain('Hidden Information') // delivery fee first shown at checkout
		expect(entries[2].journey).toMatchObject({ journeyId: 'journey-1', scriptId: 'j1-checkout', stepIndex: 2 })
		expect(entries[2].journey.ledger?.total).toBe(884)
		expect(entries[2].journey.path).toHaveLength(2)
		expect(entries[1].journey.flowFindings).toEqual([])
	})
})

describe('journeyToDatasetEntries with verified vision labels', () => {
	const base = buildRecord()
	const detections = verifyDetections(base, [
		// The pre-ticked protection box (second capture): proven, DOM box, repeats the instrument label → dropped.
		{ stepIndex: 2, shotIndex: 1, category: 'Preselection', confidence: 0.7, evidence: '"Add 1-year device protection" ticked', description: 'd', bbox: { x: 140, y: 370, width: 40, height: 40 } },
		// Quoted text not on the page → unsupported → left out.
		{ stepIndex: 0, shotIndex: 0, category: 'False Hierarchy', confidence: 0.8, evidence: '"Upgrade to Gold membership now"', description: 'd', bbox: { x: 1, y: 1, width: 50, height: 50 } },
		// A claim with a model box stays, marked as a claim.
		{ stepIndex: 0, shotIndex: 0, category: 'Reference Pricing', confidence: 0.8, evidence: 'Rs. 674', description: 'd', bbox: { x: 540, y: 700, width: 200, height: 60 } },
	])
	const record = { ...base, vision: { status: 'done' as const, analysedShots: 4, detections } }
	const entries = journeyToDatasetEntries(record)

	it('keeps claims, drops unsupported, and does not repeat an instrument label', () => {
		expect(detections.map((d) => d.check?.status)).toEqual(['proven', 'unsupported', 'claim'])
		const step0 = entries[0].auto_labels.map((l) => `${l.category}:${l.verification}`)
		expect(step0).toEqual(['Reference Pricing:claim'])
		const step2 = entries[2].auto_labels.filter((l) => l.category === 'Preselection')
		expect(step2).toHaveLength(1)
		expect(step2[0].verification).toBe('instrument')
	})
})
