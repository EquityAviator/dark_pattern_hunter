import { describe, expect, it } from 'vitest'

import { buildEvidenceSnapshot, describeIndexedElement } from './evidence'
import type { InteractiveElementDomNode } from './dom/dom_tree/type'

describe('evidence snapshot', () => {
	it('records checkbox defaults with labels (pre-ticked add-ons)', () => {
		document.body.innerHTML = `
			<label><input type="checkbox" name="insurance" checked> Add device protection (Rs 499)</label>
			<input type="checkbox" id="news"><label for="news">Send me offers</label>
			<select name="delivery"><option>Standard</option><option selected>Express (+Rs 250)</option></select>
			<div data-page-agent-ignore="true"><input type="checkbox" checked></div>
			<p>Subtotal Rs 1,299</p>`

		const snap = buildEvidenceSnapshot(new Map(), new Map())

		expect(snap.formControls).toHaveLength(3)
		const [insurance, news, delivery] = snap.formControls
		expect(insurance).toMatchObject({ type: 'checkbox', name: 'insurance', checked: true })
		expect(insurance!.label).toContain('device protection')
		expect(news).toMatchObject({ checked: false })
		expect(news!.label).toContain('Send me offers')
		expect(delivery).toMatchObject({ type: 'select' })
		expect(delivery!.selectedText).toContain('Express')
		expect(snap.visibleText).toContain('Subtotal Rs 1,299')
	})

	it('records visible text blocks with page rects (tightest element, hidden and script text skipped)', () => {
		document.body.innerHTML = `
			<div class="card"><span class="stock">Only 3 left</span> in stock <b>Rs. 2,499</b></div>
			<p style="display:none">hidden promo</p>
			<script>var x = 'not text'</script>
			<div data-page-agent-ignore="true">agent mask</div>`
		const original = HTMLElement.prototype.getBoundingClientRect
		HTMLElement.prototype.getBoundingClientRect = function () {
			return { left: 10, top: 20, width: 100, height: 18, right: 110, bottom: 38, x: 10, y: 20, toJSON() {} } as DOMRect
		}
		try {
			const snap = buildEvidenceSnapshot(new Map(), new Map())
			const texts = snap.textBlocks!.map((b) => b.text)
			expect(texts).toContain('Only 3 left')
			expect(texts).toContain('Rs. 2,499')
			expect(texts.some((t) => t.includes('in stock'))).toBe(true) // the card's own text run
			expect(texts.join(' ')).not.toMatch(/hidden promo|not text|agent mask/)
			expect(snap.textBlocks![0].pageRect).toMatchObject({ x: 10, width: 100, height: 18 })
		} finally {
			HTMLElement.prototype.getBoundingClientRect = original
		}
	})

	it('links an "ad" mark to the link of its own card, not the neighbour', () => {
		document.body.innerHTML = `<div class="grid">
			<div class="card"><span>ad</span><a href="/promo/turbo">Turbo Charger</a></div>
			<div class="card"><a href="/products/earbuds">Earbuds</a></div></div>`
		const original = HTMLElement.prototype.getBoundingClientRect
		HTMLElement.prototype.getBoundingClientRect = function () {
			return { left: 0, top: 0, width: 80, height: 20, right: 80, bottom: 20, x: 0, y: 0, toJSON() {} } as DOMRect
		}
		try {
			const mark = buildEvidenceSnapshot(new Map(), new Map()).textBlocks!.find((b) => b.text === 'ad')
			expect(mark?.adFor).toBe('/promo/turbo')
		} finally {
			HTMLElement.prototype.getBoundingClientRect = original
		}
	})

	it('marks crossed-out text (a "was" price)', () => {
		document.body.innerHTML = `<div><b>Rs. 2,499</b> <s>Rs. 4,998</s> <span style="text-decoration: line-through">Rs. 5,000</span></div>`
		const original = HTMLElement.prototype.getBoundingClientRect
		HTMLElement.prototype.getBoundingClientRect = function () {
			return { left: 0, top: 0, width: 80, height: 20, right: 80, bottom: 20, x: 0, y: 0, toJSON() {} } as DOMRect
		}
		try {
			const blocks = buildEvidenceSnapshot(new Map(), new Map()).textBlocks!
			expect(blocks.find((b) => b.text === 'Rs. 2,499')?.strike).toBeUndefined()
			expect(blocks.find((b) => b.text === 'Rs. 4,998')?.strike).toBe(true)
			expect(blocks.find((b) => b.text === 'Rs. 5,000')?.strike).toBe(true)
		} finally {
			HTMLElement.prototype.getBoundingClientRect = original
		}
	})

	it('counts an icon-only close (class "close", no text) as a close control', () => {
		document.body.innerHTML = `
			<div role="dialog" aria-modal="true"><p>Login to continue</p>
				<span class="next-dialog-close"><i class="icon-close"></i></span>
				<button>Login</button></div>`
		const original = HTMLElement.prototype.getBoundingClientRect
		HTMLElement.prototype.getBoundingClientRect = function () {
			return { left: 100, top: 100, width: 400, height: 300, right: 500, bottom: 400, x: 100, y: 100, toJSON() {} } as DOMRect
		}
		try {
			const [overlay] = buildEvidenceSnapshot(new Map(), new Map()).overlays
			expect(overlay.closeControls).toHaveLength(1)
			expect(overlay.closeControls[0].text).toBe('')
		} finally {
			HTMLElement.prototype.getBoundingClientRect = original
		}
	})

	it('describes indexed elements with their attributes', () => {
		document.body.innerHTML = `<button id="buy" aria-label="Place order">Place Order</button>`
		const ref = document.getElementById('buy') as HTMLElement
		const map = new Map<number, InteractiveElementDomNode>([
			[3, { tagName: 'button', isInteractive: true, highlightIndex: 3, ref }],
		])
		const described = describeIndexedElement(map, new Map([[3, '[3]<button>Place Order</button>']]), 3)
		expect(described).toMatchObject({ index: 3, tagName: 'button', text: 'Place Order' })
		expect(described!.attributes['aria-label']).toBe('Place order')
		expect(describeIndexedElement(map, new Map(), 9)).toBeUndefined()
	})
})
