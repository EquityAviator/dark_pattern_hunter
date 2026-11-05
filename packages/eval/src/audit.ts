/**
 * Live audit of real sites (Phase 5): prevalence, language mix and
 * case-study candidates from saved journeys. No ground truth here; what is
 * counted is what DPH reports (evidence-checked vision detections plus
 * instrument findings), split by how well it is backed.
 */
import { type CaptureDetection, type JourneyFinding, type JourneyRecord, isReported } from '@darkpatternhunter/agent'

export type PageLanguage = 'en' | 'ur' | 'roman' | 'mixed'

/** Common Roman Urdu words on shop pages (lower-case). */
const ROMAN_URDU =
	/\b(aur|hai|hain|kar(?:en|ein|o)?|kijiye|jaldi|sirf|baqi|baaqi|abhi|khareed(?:ain|en)?|mauqa|aakhri|mufat|muft|wapis|qeemat|rupay|bachat|apna|apni|hamare|hamari|liye|sath|mein)\b/gi

/** Language of a page's visible text by script share and Roman Urdu vocabulary. */
export function pageLanguage(text: string): PageLanguage {
	const letters = text.match(/\p{L}/gu)?.length ?? 0
	if (!letters) return 'en'
	const urdu = text.match(/[؀-ۿ]/g)?.length ?? 0
	const share = urdu / letters
	const roman = text.match(ROMAN_URDU)?.length ?? 0
	const words = text.split(/\s+/).length || 1
	if (share > 0.5) return 'ur'
	if (share > 0.05) return 'mixed'
	if (roman / words > 0.03 && roman >= 3) return 'roman'
	return 'en'
}

export interface SiteAudit {
	site: string
	journeys: number
	pages: number
	languages: Record<PageLanguage, number>
	/** Category → backing: instrument finding, proven vision, other reported vision. */
	categories: Record<string, { instrument: number; provenVision: number; reportedVision: number }>
}

export interface CaseStudy {
	site: string
	journeyId: string
	stepIndex: number
	shotIndex?: number
	category: string
	title: string
	why: string
	strength: 'instrument-proven' | 'vision-proven' | 'instrument-likely'
	url: string
}

const reported = (d: CaptureDetection) => isReported(d)

function siteOf(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '')
	} catch {
		return url
	}
}

export function auditSites(records: readonly JourneyRecord[]): { sites: SiteAudit[]; prevalence: { category: string; sites: number; share: number }[]; caseStudies: CaseStudy[] } {
	const bySite = new Map<string, SiteAudit>()
	const cases: CaseStudy[] = []
	for (const r of records) {
		const site = siteOf(r.startUrl)
		const a =
			bySite.get(site) ??
			({ site, journeys: 0, pages: 0, languages: { en: 0, ur: 0, roman: 0, mixed: 0 }, categories: {} } as SiteAudit)
		bySite.set(site, a)
		a.journeys++
		for (const s of r.steps) {
			if (!s.evidence) continue
			a.pages++
			a.languages[pageLanguage(s.evidence.visibleText)]++
		}
		const cat = (c: string) => (a.categories[c] ??= { instrument: 0, provenVision: 0, reportedVision: 0 })
		for (const f of r.analysis?.findings ?? []) {
			cat(f.category).instrument++
			cases.push(caseFromFinding(site, r, f))
		}
		for (const d of r.vision?.detections ?? []) {
			if (!reported(d)) continue
			const c = cat(d.category)
			if (d.check?.status === 'proven') {
				c.provenVision++
				cases.push({
					site,
					journeyId: r.id,
					stepIndex: d.stepIndex,
					shotIndex: d.shotIndex,
					category: d.category,
					title: d.evidence.slice(0, 80),
					why: d.check.reason,
					strength: 'vision-proven',
					url: r.steps[d.stepIndex]?.url ?? r.startUrl,
				})
			} else c.reportedVision++
		}
	}
	const sites = [...bySite.values()]
	const categories = [...new Set(sites.flatMap((s) => Object.keys(s.categories)))]
	const prevalence = categories
		.map((category) => {
			const n = sites.filter((s) => {
				const c = s.categories[category]
				return c && c.instrument + c.provenVision + c.reportedVision > 0
			}).length
			return { category, sites: n, share: sites.length ? n / sites.length : 0 }
		})
		.sort((a, b) => b.sites - a.sites)
	const rank = { 'instrument-proven': 0, 'vision-proven': 1, 'instrument-likely': 2 }
	// One case per site × category, strongest first.
	const seen = new Set<string>()
	const caseStudies = cases
		.sort((a, b) => rank[a.strength] - rank[b.strength])
		.filter((c) => {
			const k = `${c.site}|${c.category}`
			if (seen.has(k)) return false
			seen.add(k)
			return true
		})
	return { sites, prevalence, caseStudies }
}

function caseFromFinding(site: string, r: JourneyRecord, f: JourneyFinding): CaseStudy {
	const ev = f.evidence[f.evidence.length - 1]
	return {
		site,
		journeyId: r.id,
		stepIndex: ev?.stepIndex ?? 0,
		category: f.category,
		title: f.title,
		why: f.explanation,
		strength: f.strength === 'proven' ? 'instrument-proven' : 'instrument-likely',
		url: ev?.url ?? r.startUrl,
	}
}
