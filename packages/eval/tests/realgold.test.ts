import type { JourneyRecord } from '@darkpatternhunter/agent'
import { describe, expect, it } from 'vitest'

import { agreement, kappa, realPages, scoreRealPages, stepCategories } from '../src/realgold'

const shot = [{ data: 'x', width: 10, height: 10, scrollY: 0 }]
const record = {
	id: 'r',
	steps: [
		{ url: 'https://shop.pk/', screenshots: shot },
		{ url: 'https://shop.pk/go', screenshots: [] },
		{ url: 'https://shop.pk/p/1', screenshots: shot },
	],
	vision: {
		status: 'done',
		analysedShots: 2,
		detections: [
			{ stepIndex: 0, shotIndex: 0, category: 'Nagging', confidence: 0.9, evidence: '', description: '', check: { status: 'proven' } },
			{ stepIndex: 0, shotIndex: 0, category: 'Confirmshaming', confidence: 0.8, evidence: '', description: '', check: { status: 'ruled-out' } },
			{ stepIndex: 2, shotIndex: 0, category: 'Reference Pricing', confidence: 0.4, evidence: '', description: '', check: { status: 'grounded' } },
		],
	},
	analysis: { findings: [{ category: 'FOMO / Urgency', evidence: [{ stepIndex: 2 }] }] },
} as unknown as JourneyRecord

describe('real-page gold set', () => {
	it('one page per captured step; systems read their own categories per step', () => {
		expect(realPages('shop.pk', record).map((p) => p.key)).toEqual(['shop.pk/0', 'shop.pk/2'])
		expect([...stepCategories(record, 0, 'journey')].sort()).toEqual(['Confirmshaming', 'Nagging'])
		expect([...stepCategories(record, 0, 'full')]).toEqual(['Nagging']) // ruled-out dropped
		expect([...stepCategories(record, 2, 'full')]).toEqual(['FOMO / Urgency']) // 0.4 below the cut-off
	})

	it('scores page × category against blind labels, leaving skipped pages out', () => {
		const pages = realPages('shop.pk', record).map((page) => ({ page, record }))
		const gold = { annotator: 'A', labels: { 'shop.pk/0': ['Nagging', 'Hard To Close'], 'shop.pk/2': [] }, skipped: {} }
		const r = scoreRealPages(pages, gold, 'full')
		expect(r.pages).toBe(2)
		expect(r.counts.Nagging).toEqual({ tp: 1, fp: 0, fn: 0 })
		expect(r.counts['Hard To Close']).toEqual({ tp: 0, fp: 0, fn: 1 })
		expect(r.counts['FOMO / Urgency']).toEqual({ tp: 0, fp: 1, fn: 0 })
		const skipped = scoreRealPages(pages, { ...gold, skipped: { 'shop.pk/2': 'captcha' } }, 'full')
		expect(skipped.pages).toBe(1)
		expect(skipped.counts['FOMO / Urgency']).toBeUndefined()
	})

	it("Cohen's kappa: perfect, chance-level and the textbook example", () => {
		expect(kappa([[true, true], [false, false]]).kappa).toBe(1)
		// Landis & Koch style table: 20 yes/yes, 5 yes/no, 10 no/yes, 15 no/no → κ = 0.4
		const pairs = [
			...Array.from({ length: 20 }, () => [true, true] as [boolean, boolean]),
			...Array.from({ length: 5 }, () => [true, false] as [boolean, boolean]),
			...Array.from({ length: 10 }, () => [false, true] as [boolean, boolean]),
			...Array.from({ length: 15 }, () => [false, false] as [boolean, boolean]),
		]
		expect(kappa(pairs).kappa).toBeCloseTo(0.4, 5)
		const a = { annotator: 'A', labels: { p1: ['Nagging'], p2: [] } }
		const b = { annotator: 'B', labels: { p1: ['Nagging'], p2: ['Nagging'], p3: ['Sneaking'] } }
		const ag = agreement(a, b)
		expect(ag.pages).toBe(2)
		expect(ag.perCategory.map((c) => c.category)).toEqual(['Nagging'])
	})
})
