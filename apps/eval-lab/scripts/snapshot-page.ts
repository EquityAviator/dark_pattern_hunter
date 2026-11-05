// Injected into lab pages: the extension's evidence snapshot. Every visible
// interactive element is numbered, as the agent's DOM index does.
import { buildEvidenceSnapshot } from '../../../packages/page-controller/src/evidence'
;(window as unknown as { __dphSnapshot: () => unknown }).__dphSnapshot = () => {
	const map = new Map<number, never>()
	let i = 0
	for (const el of Array.from(document.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [role=button]'))) {
		const r = el.getBoundingClientRect()
		if (r.width === 0 && r.height === 0) continue
		map.set(i, { tagName: el.tagName.toLowerCase(), isInteractive: true, highlightIndex: i, ref: el } as never)
		i++
	}
	return buildEvidenceSnapshot(map, new Map())
}
