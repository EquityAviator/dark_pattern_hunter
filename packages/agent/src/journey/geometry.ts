/**
 * Page ↔ screenshot geometry for journey captures — Dark Pattern Hunter.
 *
 * Evidence snapshots store element rects in CSS pixels (document-relative
 * `pageRect`, viewport-relative `rect`); captures are device pixels at some
 * scroll position. These helpers turn one into the other.
 */
import type { EvidenceRect, EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import type { JourneyStepRecord } from './types'

/** `[x, y, width, height]` in screenshot pixels. */
export type PixelBox = [number, number, number, number]

export type Shot = JourneyStepRecord['screenshots'][number]

/**
 * Pixel box of a document-space rect inside one screenshot, or null when it
 * is not in view there. `fixed` rects (position: fixed / sticky) stay where
 * they were in the viewport when the snapshot was taken.
 */
export function pageRectToShot(
	rect: EvidenceRect,
	shot: Shot,
	viewport: EvidenceSnapshot['viewport'],
	fixed = false
): PixelBox | null {
	const scale = shot.width / Math.max(1, viewport.width)
	const top = fixed ? rect.y - viewport.scrollY : rect.y - shot.scrollY
	const visibleTop = Math.max(0, top)
	const visibleBottom = Math.min(viewport.height, top + rect.height)
	if (rect.width <= 0 || visibleBottom - visibleTop < Math.min(8, rect.height / 2)) return null
	return [
		Math.round(rect.x * scale),
		Math.round(visibleTop * scale),
		Math.round(rect.width * scale),
		Math.round((visibleBottom - visibleTop) * scale),
	]
}

/** Pixel box of a viewport-space rect (overlays) in a screenshot taken at the snapshot's scroll. */
export function viewportRectToShot(rect: EvidenceRect, shot: Shot, viewport: EvidenceSnapshot['viewport']): PixelBox {
	const scale = shot.width / Math.max(1, viewport.width)
	return [
		Math.round(Math.max(0, rect.x) * scale),
		Math.round(Math.max(0, rect.y) * scale),
		Math.round(Math.min(rect.width, viewport.width) * scale),
		Math.round(Math.min(rect.height, viewport.height) * scale),
	]
}

/** Screenshot of the step closest to a scroll position. */
export function nearestShot(step: JourneyStepRecord, scrollY: number): number {
	let best = 0
	step.screenshots.forEach((s, i) => {
		if (Math.abs(s.scrollY - scrollY) < Math.abs(step.screenshots[best].scrollY - scrollY)) best = i
	})
	return best
}

export function boxArea(b: PixelBox): number {
	return Math.max(0, b[2]) * Math.max(0, b[3])
}

/** Intersection over union of two pixel boxes. */
export function iou(a: PixelBox, b: PixelBox): number {
	const x1 = Math.max(a[0], b[0])
	const y1 = Math.max(a[1], b[1])
	const x2 = Math.min(a[0] + a[2], b[0] + b[2])
	const y2 = Math.min(a[1] + a[3], b[1] + b[3])
	const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
	const union = boxArea(a) + boxArea(b) - inter
	return union > 0 ? inter / union : 0
}

/** Does box `outer` contain the centre of box `inner`? */
export function containsCentre(outer: PixelBox, inner: PixelBox): boolean {
	const cx = inner[0] + inner[2] / 2
	const cy = inner[1] + inner[3] / 2
	return cx >= outer[0] && cx <= outer[0] + outer[2] && cy >= outer[1] && cy <= outer[1] + outer[3]
}

export function unionBox(a: PixelBox, b: PixelBox): PixelBox {
	const x = Math.min(a[0], b[0])
	const y = Math.min(a[1], b[1])
	return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y]
}

export const toPixelBox = (b: { x: number; y: number; width: number; height: number }): PixelBox => [
	Math.round(b.x),
	Math.round(b.y),
	Math.round(b.width),
	Math.round(b.height),
]

export const fromPixelBox = (b: PixelBox) => ({ x: b[0], y: b[1], width: b[2], height: b[3] })
