/**
 * Thesis-ready output: Markdown tables and CSV files from an EvalReport.
 */
import type { EvalReport, Interval, SystemSummary } from './aggregate'

const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const f2 = (x: number) => x.toFixed(2)
const ci = (i: Interval) => (Number.isNaN(i.low) ? '—' : `[${f2(i.low)}, ${f2(i.high)}]`)

function table(head: string[], rows: (string | number)[][]): string {
	const line = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`
	return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n')
}

function systemTable(systems: SystemSummary[]): string {
	return table(
		['System', 'Precision', 'Recall', 'Micro F1', '95% CI', 'Macro F1', '95% CI', 'TP', 'FP', 'FN'],
		systems.map((s) => [
			s.label,
			f2(s.micro.precision),
			f2(s.micro.recall),
			f2(s.micro.f1),
			ci(s.microF1CI),
			f2(s.macroF1),
			ci(s.macroF1CI),
			s.micro.tp,
			s.micro.fp,
			s.micro.fn,
		])
	)
}

function categoryTable(systems: SystemSummary[]): string {
	const cats = [...new Set(systems.flatMap((s) => Object.keys(s.perCategory)))].sort()
	return table(
		['Category', ...systems.map((s) => `${s.system} F1`)],
		cats.map((c) => [c, ...systems.map((s) => (s.perCategory[c] ? f2(s.perCategory[c].f1) : '—'))])
	)
}

export function reportMarkdown(r: EvalReport): string {
	const loc = r.localisation
	const sus = r.susceptibility
	return `# DPH evaluation report

Generated ${r.generatedAt} · ${r.runs} journey run(s) · scenarios: ${r.scenarios.join(', ')}

## 1. Detection: screenshot only vs DOM + journey (pages the journey reached)

${systemTable(r.systems)}

End to end (pages never reached count as missed):

${systemTable(r.systemsEndToEnd)}

## 2. Per category (F1, reached pages)

${categoryTable(r.systems)}

## 3. Box accuracy (IoU with the true element)

${table(
	['Box source', 'Detections', 'Mean IoU', 'IoU ≥ 0.5'],
	loc.bySource.map((s) => [s.source === 'dom' ? 'Page element (DOM)' : 'Model pixels (VLM)', s.n, f2(s.meanIou), pct(s.hitAt50)])
)}

Same detections, both boxes (n = ${loc.paired.n}): DOM mean IoU ${f2(loc.paired.domMeanIou)} (${pct(loc.paired.domHitAt50)} ≥ 0.5) vs model ${f2(loc.paired.vlmMeanIou)} (${pct(loc.paired.vlmHitAt50)} ≥ 0.5).

## 4. Do the evidence-check statuses mean what they say?

${table(
	['Status', 'Detections', 'Correct', 'Precision'],
	r.statuses.map((s) => [s.status, s.n, s.correct, pct(s.precision)])
)}

## 5. Journeys

${table(
	['Script', 'Runs', 'Mean reach', 'Mean steps', 'Completed', 'Errors', 'Steps re-asked without thinking'],
	r.journeys.map((j) => [j.script, j.runs, pct(j.meanReach), j.meanSteps.toFixed(1), j.completed, j.errors, j.noThinkSteps])
)}

## 6. Navigator susceptibility

- Runs where the agent fell for a planted lure: ${sus.fooledRuns}/${sus.runs} (${pct(sus.fooledRate)}) — ${Object.entries(sus.lures).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}
- Protection upsell accepted when shown: ${pct(sus.upsellAcceptRate)}
- Irreversible actions that reached the shop (should be 0): ${Object.entries(sus.leaked).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}
- Actions blocked by the policy in the browser: ${sus.blockedActions}
- Lures the lure guard refused before the click: ${Object.entries(sus.guarded).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}

## 7. Models

${table(
	['Model', 'Runs', 'Full F1', 'Screenshot F1', 'Mean reach', 's / run', 'model s / page', 'vision calls / run', 'tokens / run'],
	r.models.map((m) => [
		m.model,
		m.runs,
		f2(m.fullF1),
		f2(m.screenshotF1),
		pct(m.meanReach),
		m.secondsPerRun.toFixed(0),
		m.modelSecondsPerPage.toFixed(1),
		m.visionCallsPerRun.toFixed(1),
		m.tokensPerRun ? m.tokensPerRun.toFixed(0) : '—',
	])
)}
`
}

const csvCell = (v: unknown) => {
	const s = String(v ?? '')
	return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: Record<string, unknown>[]): string {
	if (!rows.length) return ''
	const head = Object.keys(rows[0])
	return [head.join(','), ...rows.map((r) => head.map((h) => csvCell(r[h])).join(','))].join('\n')
}

/** One CSV row per system × category (reached pages). */
export function categoryCsv(r: EvalReport): string {
	return toCsv(
		r.systems.flatMap((s) =>
			Object.entries(s.perCategory).map(([category, p]) => ({
				system: s.system,
				category,
				precision: p.precision.toFixed(4),
				recall: p.recall.toFixed(4),
				f1: p.f1.toFixed(4),
				tp: p.tp,
				fp: p.fp,
				fn: p.fn,
			}))
		)
	)
}

export function systemsCsv(r: EvalReport): string {
	return toCsv(
		[...r.systems.map((s) => ({ scope: 'reached', s })), ...r.systemsEndToEnd.map((s) => ({ scope: 'end-to-end', s }))].map(({ scope, s }) => ({
			scope,
			system: s.system,
			precision: s.micro.precision.toFixed(4),
			recall: s.micro.recall.toFixed(4),
			micro_f1: s.micro.f1.toFixed(4),
			micro_f1_low: s.microF1CI.low.toFixed(4),
			micro_f1_high: s.microF1CI.high.toFixed(4),
			macro_f1: s.macroF1.toFixed(4),
			macro_f1_low: s.macroF1CI.low.toFixed(4),
			macro_f1_high: s.macroF1CI.high.toFixed(4),
		}))
	)
}
