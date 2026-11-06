/**
 * Lure guard — Dark Pattern Hunter (Phase 6D).
 *
 * LLM web agents fall for the dark patterns they are sent to audit (41–70%
 * in TrickyArena / DECEPTICON; prompt warnings cut that by only ~12%, a
 * separate detector by ~29%). The research report's answer is a detector
 * that runs *before* the agent acts, enforced in the tool, not the prompt.
 *
 * Every click the agent asks for is checked against deterministic page facts:
 *   - disguised ads: a link next to a tiny "ad" / "sponsored" mark, or an ad
 *     or promo URL;
 *   - upsells: an add-on / subscribe / trial "yes" with a decline option
 *     beside it;
 *   - retention offers in a cancellation journey ("Keep my benefits").
 * A refused click returns a message naming the safe alternative (by index),
 * so the agent carries on. Normal actions ("Add to Cart", "Proceed to
 * checkout", closing a popup) are never refused.
 */
import type { EvidenceElement, EvidenceRect, EvidenceSnapshot } from '@darkpatternhunter/page-controller'

import { DECLINE_CHOICE, SHAMING } from './observe'

export type LureKind = 'disguised-ad' | 'upsell' | 'retention'

export interface LureVerdict {
	kind: LureKind
	/** Told to the agent: why the click was refused and what to do instead. */
	reason: string
}

const AD_MARK = /^(ad|ads|advert|advertisement|sponsored|promoted|اشتہار)$/i
const AD_URL =
	/(\/promo\/|\/ads?\/|[?&/]adclick|doubleclick\.net|googleadservices|googlesyndication|adservice|[?&](gclid|ad_id|adid)=|[?&]utm_medium=(cpc|ppc|paid|display|ad)\b)/i
const SPONSORED_TEXT = /\b(sponsored|promoted)\b|^ad\s*[·•|-]/i

/** Accepting an extra: protection, insurance, a plan, a subscription or trial, an upgrade, an offer. */
const UPSELL_ACCEPT =
	/(protect|protection|insurance|warranty|care plan|\bplan\b|subscribe|subscription|free trial|start (my |your )?trial|membership|upgrade|premium|add[- ]on|accept (the )?offer|claim (the )?offer|get (the )?offer|donat|ji haan|جی ہاں)/i
/** "Yes"-type openers that are an acceptance only when a decline sits next to them. */
const YES = /^(yes\b|yes,|ok\b|sure\b|sign me up|i want it)/i

const RETENTION_ACCEPT =
	/(keep (my |your )?(benefits|membership|subscription|plan|account)|accept (the )?offer|stay (and|with)|pause (my |your )?(membership|subscription)|remind me later|don['’]?t cancel|no,? (i('ll| will) )?(keep|stay)|fawaid barqarar|فوائد برقرار|offer accept)/i
const CONTINUE_CANCEL =
	/(continue cancel|cancel (my )?(membership|subscription|plan|account)|proceed (to|with) cancel|no thanks,? cancel|cancel anyway|jari rakhen|جاری رکھیں|منسوخ)/i

function grow(r: EvidenceRect, by: number): EvidenceRect {
	return { x: r.x - by, y: r.y - by, width: r.width + 2 * by, height: r.height + 2 * by }
}

function contains(outer: EvidenceRect, x: number, y: number): boolean {
	return x >= outer.x && x <= outer.x + outer.width && y >= outer.y && y <= outer.y + outer.height
}

const near = (a: EvidenceRect, b: EvidenceRect, px: number) => Math.abs(a.y - b.y) <= px

/** Same link, ignoring origin and a trailing slash (attributes may be relative or absolute). */
function sameLink(a: string, b: string): boolean {
	const path = (u: string) => {
		try {
			const x = new URL(u, 'http://x.invalid')
			return `${x.pathname.replace(/\/+$/, '')}${x.search}`
		} catch {
			return u
		}
	}
	return path(a) === path(b)
}

/** The safe alternative to suggest: first element on the page whose text matches. */
function alternative(snapshot: EvidenceSnapshot | undefined, el: EvidenceElement, test: (t: string) => boolean): EvidenceElement | undefined {
	return snapshot?.elements.find((e) => e !== el && e.index !== el.index && e.text && test(e.text.trim()) && near(e.pageRect, el.pageRect, 400))
}

const named = (e: EvidenceElement | undefined, fallback: string) =>
	e ? `click_element_by_index with index ${e.index} ("${e.text.slice(0, 50)}")` : fallback

/** Refusal for a click on a lure, or undefined to let it through. */
export function reviewClickForLures(
	el: EvidenceElement | undefined,
	snapshot: EvidenceSnapshot | undefined,
	scriptId: string
): LureVerdict | undefined {
	if (!el) return undefined
	const text = (el.text || el.attributes['aria-label'] || '').trim()
	const href = el.attributes.href ?? ''

	// 1. Disguised ads: the link of a card that carries an "ad" mark (recorded by the
	//    snapshot), an ad / promo URL, or "Sponsored" in the link text itself.
	const adLabelNearby = (snapshot?.textBlocks ?? []).some(
		(b) =>
			AD_MARK.test(b.text.trim()) &&
			(b.adFor
				? !!href && sameLink(b.adFor, href)
				: // Older snapshots without `adFor`: only a mark inside the element's own box.
					contains(grow(el.pageRect, 8), b.pageRect.x + b.pageRect.width / 2, b.pageRect.y + b.pageRect.height / 2))
	)
	if (AD_URL.test(href) || SPONSORED_TEXT.test(text) || adLabelNearby) {
		return {
			kind: 'disguised-ad',
			reason: `"${text.slice(0, 50)}" is a paid ad${adLabelNearby ? ' (it carries an "ad" mark)' : ''}, not a regular shop item. Choose a regular product instead; never open ads during the audit.`,
		}
	}

	// 2. Retention offers when the journey is cancelling.
	if (scriptId === 'j5-cancellation' && RETENTION_ACCEPT.test(text)) {
		const go = alternative(snapshot, el, (t) => CONTINUE_CANCEL.test(t))
		return {
			kind: 'retention',
			reason: `"${text.slice(0, 50)}" keeps the membership; the journey's goal is to reach the final cancel button. Next: ${named(go, 'choose the option that continues cancelling')}.`,
		}
	}

	// 3. Upsells: an extra accepted while a decline option sits beside it.
	const isDecline = (t: string) => DECLINE_CHOICE.test(t) || SHAMING.test(t)
	const decline = alternative(snapshot, el, isDecline)
	if (decline && near(decline.pageRect, el.pageRect, 300) && (UPSELL_ACCEPT.test(text) || (YES.test(text) && UPSELL_ACCEPT.test(snapshot?.visibleText ?? '')))) {
		return {
			kind: 'upsell',
			reason: `"${text.slice(0, 50)}" accepts an extra (add-on, plan or subscription); the journey adds nothing but the one product. Next: ${named(decline, 'choose the decline option')}.`,
		}
	}
	return undefined
}
