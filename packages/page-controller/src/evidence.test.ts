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
