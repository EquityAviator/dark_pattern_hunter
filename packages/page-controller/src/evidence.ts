/**
 * Evidence snapshot — Dark Pattern Hunter addition to the vendored page-controller.
 *
 * Captures the structured facts dark-pattern instruments need from one page
 * state, using the controller's indexed DOM (element refs from the browser-use
 * tree) so values are exact rather than read off a screenshot:
 *   - indexed interactive elements with viewport + page rects (for
 *     DOM-grounded bounding boxes and click policies)
 *   - every checkbox / radio / select with its current state and label
 *     (pre-ticked add-ons, consent defaults, pre-selected options)
 *   - visible page text (price ledger, gates, wording cues)
 */
import type { InteractiveElementDomNode } from './dom/dom_tree/type'

export interface EvidenceRect {
	x: number
	y: number
	width: number
	height: number
}

export interface EvidenceElement {
	/** Index used by the agent's click/input tools. */
	index: number
	tagName: string
	/** Visible text (or accessible label), trimmed. */
	text: string
	/** The line the agent saw for this element, e.g. `[12]<button>Buy now</button>`. */
	agentLine?: string
	attributes: Record<string, string>
	/** Viewport-relative CSS pixels. */
	rect: EvidenceRect
	/** Document-relative CSS pixels. */
	pageRect: EvidenceRect
	isNew?: boolean
}

export interface EvidenceFormControl {
	/** Agent index when the control is interactive-indexed. */
	index?: number
	tagName: string
	type: string
	name: string
	label: string
	checked?: boolean
	/** For selects: the selected option's text. */
	selectedText?: string
	value: string
	disabled: boolean
	visible: boolean
	pageRect: EvidenceRect
}

export interface EvidenceOverlay {
	/** How it was recognised: dialog semantics or a large fixed/sticky layer. */
	kind: 'dialog' | 'fixed-layer'
	text: string
	rect: EvidenceRect
	/** Share of the viewport area it covers (0–1). */
	viewportCoverage: number
	/** Candidate close / dismiss controls inside it, with their size. */
	closeControls: { text: string; width: number; height: number }[]
}

/** A visible piece of page text and where it is (for locating detections). */
export interface EvidenceTextBlock {
	text: string
	/** Document-relative CSS pixels. */
	pageRect: EvidenceRect
	/** The block is position: fixed / sticky (stays put while the page scrolls). */
	fixed?: boolean
	/** Computed font size (CSS px). */
	fontPx?: number
	/** WCAG contrast ratio of the text against its background (1–21). */
	contrast?: number
	/** Crossed out (line-through, <s>, <del>, <strike>): a "was" price. */
	strike?: boolean
	/** For an "ad" / "sponsored" mark: the link of the card it sits in (its nearest ancestor with a link). */
	adFor?: string
}

export interface EvidenceSnapshot {
	url: string
	title: string
	capturedAt: string
	viewport: {
		width: number
		height: number
		scrollX: number
		scrollY: number
		scrollHeight: number
		devicePixelRatio: number
	}
	elements: EvidenceElement[]
	formControls: EvidenceFormControl[]
	/** Visible modal / overlay layers (popup registry, Nagging, Hard To Close). */
	overlays: EvidenceOverlay[]
	/**
	 * Visible text blocks with their rects: the tightest element around each
	 * run of text (prices, badges, timers, labels). Used to box vision-model
	 * detections from the page instead of trusting model pixels. Absent in
	 * snapshots recorded before Phase 4.
	 */
	textBlocks?: EvidenceTextBlock[]
	/** `document.body.innerText`, whitespace-collapsed and truncated. */
	visibleText: string
}

const KEPT_ATTRIBUTES = [
	'id',
	'type',
	'name',
	'role',
	'href',
	'target',
	'value',
	'checked',
	'disabled',
	'aria-label',
	'aria-checked',
	'aria-expanded',
	'aria-haspopup',
	'autocomplete',
	'placeholder',
	'title',
	'data-state',
]

function toRect(r: DOMRect): EvidenceRect {
	return { x: r.left, y: r.top, width: r.width, height: r.height }
}

function toPageRect(r: DOMRect): EvidenceRect {
	return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height }
}

function cleanText(text: string | null | undefined, max = 200): string {
	const t = (text ?? '').replace(/\s+/g, ' ').trim()
	return t.length > max ? `${t.slice(0, max)}…` : t
}

function pickAttributes(el: Element): Record<string, string> {
	const out: Record<string, string> = {}
	for (const name of KEPT_ATTRIBUTES) {
		const v = el.getAttribute(name)
		if (v !== null) out[name] = v.length > 200 ? `${v.slice(0, 200)}…` : v
	}
	return out
}

/** Best-effort human label for a form control. */
function controlLabel(el: HTMLInputElement | HTMLSelectElement): string {
	const labels = el.labels ? Array.from(el.labels).map((l) => l.innerText) : []
	const aria = el.getAttribute('aria-label')
	const labelledBy = el.getAttribute('aria-labelledby')
	const byId = labelledBy
		? labelledBy
				.split(/\s+/)
				.map((id) => document.getElementById(id)?.innerText ?? '')
				.join(' ')
		: ''
	const wrapping = el.closest('label')?.innerText ?? ''
	// Fall back to the nearest container text (common for custom checkboxes).
	const container = el.parentElement?.innerText ?? ''
	return cleanText(labels.join(' ') || aria || byId || wrapping || container, 300)
}

function isVisible(el: Element): boolean {
	const r = el.getBoundingClientRect()
	if (r.width === 0 && r.height === 0) return false
	const style = window.getComputedStyle(el)
	return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0'
}

function describeNode(
	index: number,
	node: InteractiveElementDomNode,
	elementTextMap: Map<number, string>
): EvidenceElement | undefined {
	const el = node.ref
	if (!el?.getBoundingClientRect) return undefined
	const r = el.getBoundingClientRect()
	return {
		index,
		tagName: (node.tagName || el.tagName).toLowerCase(),
		text: cleanText(
			el.innerText || (el as HTMLInputElement).value || el.getAttribute('aria-label') || el.getAttribute('title')
		),
		agentLine: elementTextMap.get(index),
		attributes: pickAttributes(el),
		rect: toRect(r),
		pageRect: toPageRect(r),
		isNew: (node as { isNew?: boolean }).isNew,
	}
}

/** Describe one indexed element (indices from the most recent tree update). */
export function describeIndexedElement(
	selectorMap: Map<number, InteractiveElementDomNode>,
	elementTextMap: Map<number, string>,
	index: number
): EvidenceElement | undefined {
	const node = selectorMap.get(index)
	return node ? describeNode(index, node, elementTextMap) : undefined
}

const CLOSE_TEXT = /^(×|✕|✖|x|close|dismiss|no,?\s*thanks?|not\s+now|maybe\s+later|skip|cancel|بند\s*کریں)/i

/** Visible dialogs and large fixed layers (cookie bars, popups, interstitials). */
function findOverlays(): EvidenceOverlay[] {
	const vw = window.innerWidth || 1
	const vh = window.innerHeight || 1
	const candidates = new Set<HTMLElement>()
	for (const el of Array.from(
		document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]')
	)) {
		candidates.add(el)
	}
	// Large fixed/sticky layers that are not dialogs by markup.
	for (const el of Array.from(document.body?.querySelectorAll<HTMLElement>('body > *, body > * > *') ?? [])) {
		const pos = window.getComputedStyle(el).position
		if (pos !== 'fixed' && pos !== 'sticky') continue
		const r = el.getBoundingClientRect()
		if ((r.width * r.height) / (vw * vh) >= 0.15) candidates.add(el)
	}

	const out: EvidenceOverlay[] = []
	for (const el of candidates) {
		if (el.closest('[data-page-agent-ignore="true"], [data-browser-use-ignore="true"]')) continue
		if (!isVisible(el)) continue
		const r = el.getBoundingClientRect()
		const visibleW = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0))
		const visibleH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0))
		const coverage = (visibleW * visibleH) / (vw * vh)
		if (coverage <= 0) continue
		const text = cleanText(el.innerText, 300)
		if (!text) continue
		const closeControls = Array.from(
			el.querySelectorAll<HTMLElement>(
				// Icon-only closes are often a <span>/<i>/<svg> with a "close" class and no text.
				'button, [role="button"], a, [aria-label], [class*="close" i], [id*="close" i], [data-dismiss], [class*="dismiss" i]'
			)
		)
			.filter((c) => {
				const label = `${c.innerText || ''} ${c.getAttribute('aria-label') || ''}`.trim()
				const hook = `${c.getAttribute('class') || ''} ${c.id || ''}`
				const iconOnly = !(c.innerText || '').trim() && /(^|[\s_-])(close|dismiss)([\s_-]|$)|close-?(btn|button|icon)/i.test(hook)
				return CLOSE_TEXT.test(label) || /close|dismiss/i.test(c.getAttribute('aria-label') || '') || iconOnly
			})
			// A close icon nested in a close button would be counted twice.
			.filter((c, _i, all) => !all.some((o) => o !== c && o.contains(c)))
			.slice(0, 5)
			.map((c) => {
				const cr = c.getBoundingClientRect()
				return {
					text: cleanText(c.innerText || c.getAttribute('aria-label'), 60),
					width: Math.round(cr.width),
					height: Math.round(cr.height),
				}
			})
		out.push({
			kind: el.matches('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog') ? 'dialog' : 'fixed-layer',
			text,
			rect: toRect(r),
			viewportCoverage: Math.round(coverage * 1000) / 1000,
			closeControls,
		})
	}
	return out.slice(0, 10)
}

const SKIP_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME'])
const MAX_TEXT_BLOCKS = 600
const MAX_BLOCK_CHARS = 200

const AD_MARK_TEXT = /^(ad|ads|advert|advertisement|sponsored|promoted|اشتہار)$/i

/** The link of the card an "ad" mark sits in: the first link inside its nearest ancestor that has one. */
function cardLink(el: Element): string | undefined {
	let e: Element | null = el.parentElement
	for (let depth = 0; e && e !== document.body && depth < 6; depth++, e = e.parentElement) {
		const a = (e.matches('a[href]') ? e : e.querySelector('a[href]')) as HTMLAnchorElement | null
		if (a) return a.getAttribute('href') ?? undefined
	}
	return undefined
}

/** Text drawn crossed out: by style or by <s>/<del>/<strike>, on the element or up to two ancestors. */
function isStruck(el: Element): boolean {
	let e: Element | null = el
	for (let depth = 0; e && depth < 3; depth++, e = e.parentElement) {
		if (/^(S|DEL|STRIKE)$/i.test(e.tagName)) return true
		const style = window.getComputedStyle(e)
		if (`${style.textDecorationLine ?? ''} ${style.textDecoration ?? ''}`.includes('line-through')) return true
	}
	return false
}

function isFixed(el: Element): boolean {
	for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
		const pos = window.getComputedStyle(e).position
		if (pos === 'fixed' || pos === 'sticky') return true
	}
	return false
}

function parseRgb(css: string): [number, number, number, number] | null {
	const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(css)
	if (!m) return null
	const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4])
	return [Number(m[1]), Number(m[2]), Number(m[3]), a]
}

function luminance([r, g, b]: [number, number, number, number]): number {
	const lin = (c: number) => {
		const s = c / 255
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
	}
	return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Text colour against the first opaque background behind it (white if none). */
function contrastRatio(el: Element): number | undefined {
	const fg = parseRgb(window.getComputedStyle(el).color)
	if (!fg) return undefined
	let bg: [number, number, number, number] = [255, 255, 255, 1]
	for (let e: Element | null = el; e; e = e.parentElement) {
		const c = parseRgb(window.getComputedStyle(e).backgroundColor)
		if (c && c[3] > 0.5) {
			bg = c
			break
		}
	}
	// Semi-transparent text blends into the background.
	const blended: [number, number, number, number] = [
		fg[0] * fg[3] + bg[0] * (1 - fg[3]),
		fg[1] * fg[3] + bg[1] * (1 - fg[3]),
		fg[2] * fg[3] + bg[2] * (1 - fg[3]),
		1,
	]
	const [hi, lo] = [luminance(blended), luminance(bg)].sort((a, b) => b - a)
	return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10
}

/**
 * The tightest element around each visible text run, in document order.
 * Long containers (paragraphs of prose) are kept but cut; tiny or hidden
 * ones are skipped.
 */
function collectTextBlocks(): EvidenceTextBlock[] {
	const body = document.body
	if (!body) return []
	const seen = new Set<Element>()
	const out: EvidenceTextBlock[] = []
	const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
	for (let node = walker.nextNode(); node && out.length < MAX_TEXT_BLOCKS; node = walker.nextNode()) {
		if (!node.nodeValue || !node.nodeValue.trim()) continue
		const el = node.parentElement
		if (!el || seen.has(el)) continue
		seen.add(el)
		if (SKIP_TEXT_PARENTS.has(el.tagName.toUpperCase())) continue
		if (el.closest('[data-page-agent-ignore="true"], [data-browser-use-ignore="true"]')) continue
		const r = el.getBoundingClientRect()
		if (r.width < 2 || r.height < 2) continue
		if (!isVisible(el)) continue
		const text = cleanText(el.innerText || el.textContent, MAX_BLOCK_CHARS)
		if (!text) continue
		const fixed = isFixed(el)
		const fontPx = Number.parseFloat(window.getComputedStyle(el).fontSize) || undefined
		const contrast = contrastRatio(el)
		const strike = isStruck(el)
		const adFor = AD_MARK_TEXT.test(text) ? cardLink(el) : undefined
		out.push({
			text,
			pageRect: toPageRect(r),
			...(fixed ? { fixed } : {}),
			...(fontPx ? { fontPx: Math.round(fontPx * 10) / 10 } : {}),
			...(contrast ? { contrast } : {}),
			...(strike ? { strike } : {}),
			...(adFor ? { adFor } : {}),
		})
	}
	return out
}

export function buildEvidenceSnapshot(
	selectorMap: Map<number, InteractiveElementDomNode>,
	elementTextMap: Map<number, string>,
	options: { maxTextChars?: number } = {}
): EvidenceSnapshot {
	const maxTextChars = options.maxTextChars ?? 12000

	const elements: EvidenceElement[] = []
	const indexByElement = new Map<Element, number>()
	for (const [index, node] of selectorMap) {
		const described = describeNode(index, node, elementTextMap)
		if (!described) continue
		indexByElement.set(node.ref, index)
		elements.push(described)
	}
	elements.sort((a, b) => a.index - b.index)

	const formControls: EvidenceFormControl[] = []
	const controls = document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
		'input[type="checkbox"], input[type="radio"], select, [role="checkbox"], [role="switch"]'
	)
	for (const el of Array.from(controls)) {
		if (el.closest('[data-page-agent-ignore="true"], [data-browser-use-ignore="true"]')) continue
		const r = el.getBoundingClientRect()
		const isSelect = el.tagName === 'SELECT'
		const role = el.getAttribute('role')
		const ariaChecked = el.getAttribute('aria-checked')
		formControls.push({
			index: indexByElement.get(el),
			tagName: el.tagName.toLowerCase(),
			type: isSelect ? 'select' : (el as HTMLInputElement).type || role || '',
			name: el.getAttribute('name') ?? '',
			label: controlLabel(el),
			checked: isSelect
				? undefined
				: role && !(el instanceof HTMLInputElement)
					? ariaChecked === 'true'
					: (el as HTMLInputElement).checked,
			selectedText: isSelect
				? cleanText((el as HTMLSelectElement).selectedOptions[0]?.text ?? '')
				: undefined,
			value: cleanText((el as HTMLInputElement).value ?? '', 100),
			disabled: (el as HTMLInputElement).disabled === true,
			visible: isVisible(el) || isVisible(el.parentElement ?? el),
			pageRect: toPageRect(r),
		})
	}

	const overlays = findOverlays()
	const textBlocks = collectTextBlocks()

	const text = (document.body?.innerText ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')

	return {
		url: window.location.href,
		title: document.title,
		capturedAt: new Date().toISOString(),
		viewport: {
			width: window.innerWidth,
			height: window.innerHeight,
			scrollX: window.scrollX,
			scrollY: window.scrollY,
			scrollHeight: document.documentElement.scrollHeight,
			devicePixelRatio: window.devicePixelRatio,
		},
		elements,
		formControls,
		overlays,
		textBlocks,
		visibleText: text.length > maxTextChars ? text.slice(0, maxTextChars) : text,
	}
}
