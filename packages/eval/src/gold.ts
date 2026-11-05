/**
 * Gold-set scoring: automatic labels vs labels a person verified in Dataset
 * Collection (Phase 5). Real pages, so no lab truth: a verified label is the
 * truth for its screenshot.
 *
 * A predicted label matches a gold label of the same category on the same
 * image when their boxes overlap (IoU ≥ threshold, default 0.3 — boxes drawn
 * by hand are loose). Labels without a box match on category alone.
 */
import { type PixelBox, iou } from '@darkpatternhunter/agent'

import { type PRF, prf } from './aggregate'
import type { CategoryCounts } from './score'

export interface GoldLabel {
	category: string
	/** `[x, y, w, h]` in image pixels; undefined when the label has no box. */
	box?: PixelBox
}

export interface GoldImage {
	id: string
	gold: GoldLabel[]
	predicted: GoldLabel[]
}

export function scoreGold(
	images: readonly GoldImage[],
	options: { iouThreshold?: number; normalise?: (category: string) => string } = {}
): { perCategory: Record<string, PRF>; micro: PRF; images: number } {
	const thr = options.iouThreshold ?? 0.3
	const norm = options.normalise ?? ((c: string) => c)
	const cc: CategoryCounts = {}
	const bump = (c: string, k: 'tp' | 'fp' | 'fn') => ((cc[c] ??= { tp: 0, fp: 0, fn: 0 })[k]++)
	for (const img of images) {
		const gold = img.gold.map((g) => ({ ...g, category: norm(g.category), used: false }))
		const predicted = img.predicted.map((p) => ({ ...p, category: norm(p.category) }))
		for (const p of predicted) {
			// Best unused gold label of the same category.
			let best: (typeof gold)[number] | undefined
			let bestIou = -1
			for (const g of gold) {
				if (g.used || g.category !== p.category) continue
				const o = p.box && g.box ? iou(p.box, g.box) : 1
				if (o >= thr && o > bestIou) {
					best = g
					bestIou = o
				}
			}
			if (best) {
				best.used = true
				bump(p.category, 'tp')
			} else bump(p.category, 'fp')
		}
		for (const g of gold) if (!g.used) bump(g.category, 'fn')
	}
	const total = { tp: 0, fp: 0, fn: 0 }
	for (const c of Object.values(cc)) {
		total.tp += c.tp
		total.fp += c.fp
		total.fn += c.fn
	}
	return {
		perCategory: Object.fromEntries(Object.entries(cc).map(([k, c]) => [k, prf(c)])),
		micro: prf(total),
		images: images.length,
	}
}
