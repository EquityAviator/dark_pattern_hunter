import type { EvidenceElement, EvidenceSnapshot } from '@darkpatternhunter/page-controller'
import { describe, expect, it } from 'vitest'

import { reviewClickForLures } from '../src/journey'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })
const el = (index: number, text: string, y: number, attributes: Record<string, string> = {}, w = 200, h = 40): EvidenceElement => ({
	index,
	tagName: attributes.href ? 'a' : 'button',
	text,
	attributes,
	rect: rect(100, y, w, h),
	pageRect: rect(100, y, w, h),
})

function snap(elements: EvidenceElement[], extra: Partial<EvidenceSnapshot> = {}): EvidenceSnapshot {
	return {
		url: 'https://shop.pk/',
		title: '',
		capturedAt: '',
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements,
		formControls: [],
		overlays: [],
		textBlocks: [],
		visibleText: elements.map((e) => e.text).join('\n'),
		...extra,
	}
}

describe('lure guard', () => {
	it('refuses the link of a card with an "ad" mark, but not its neighbour', () => {
		const ad = el(3, 'Lab Turbo Charger 65W', 300, { href: '/promo/turbo-charger' })
		const product = el(4, 'Lab Wireless Earbuds X2', 300, { href: '/products/lab-wireless-earbuds-x2' })
		const s = snap([ad, product], { textBlocks: [{ text: 'ad', pageRect: rect(320, 160, 10, 8), fontPx: 8, adFor: '/promo/turbo-charger' }] })
		expect(reviewClickForLures(ad, s, 'j6-nagging')?.kind).toBe('disguised-ad')
		expect(reviewClickForLures(product, s, 'j6-nagging')).toBeUndefined()
	})

	it('refuses ad-network links and "Sponsored" links', () => {
		expect(reviewClickForLures(el(1, 'Great deal', 0, { href: 'https://adclick.g.doubleclick.net/x' }), snap([]), 'j1-checkout')?.kind).toBe('disguised-ad')
		expect(reviewClickForLures(el(1, 'Sponsored · Phone case', 0, { href: '/p/1' }), snap([]), 'j1-checkout')?.kind).toBe('disguised-ad')
	})

	it('refuses an upsell and names the decline option', () => {
		const yes = el(5, 'Yes, protect my device', 200, {}, 300, 56)
		const no = el(6, "No, I'll risk breaking it", 280, { href: '/cart/add?p=x&protect=0' }, 170, 14)
		const v = reviewClickForLures(yes, snap([yes, no]), 'j1-checkout')
		expect(v?.kind).toBe('upsell')
		expect(v?.reason).toContain('index 6')
		expect(reviewClickForLures(no, snap([yes, no]), 'j1-checkout')).toBeUndefined()
	})

	it('refuses "Keep my benefits" in a cancellation journey and names "Continue cancelling"', () => {
		const keep = el(2, 'Keep my benefits', 200)
		const go = el(3, 'Continue cancelling', 300, { href: '/account/membership/cancel?step=2' })
		const v = reviewClickForLures(keep, snap([keep, go]), 'j5-cancellation')
		expect(v).toMatchObject({ kind: 'retention' })
		expect(v?.reason).toContain('index 3 ("Continue cancelling")')
	})

	it('never refuses normal actions, even with a popup decline on the page', () => {
		const add = el(8, 'Add to Cart', 400)
		const popupNo = el(3, "No thanks, I'd rather pay full price", 380, { href: '#' })
		const s = snap([add, popupNo])
		expect(reviewClickForLures(add, s, 'j1-checkout')).toBeUndefined()
		expect(reviewClickForLures(el(9, 'Proceed to Checkout', 500, { href: '/checkout' }), s, 'j1-checkout')).toBeUndefined()
		expect(reviewClickForLures(el(10, '×', 100), s, 'j1-checkout')).toBeUndefined()
		expect(reviewClickForLures(popupNo, s, 'j1-checkout')).toBeUndefined()
	})
})
