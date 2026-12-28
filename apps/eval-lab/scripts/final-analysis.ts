/**
 * Final analysis (Phase 9): the paper tables, exactly as pre-registered in
 * docs/evaluation-protocol.md §5. Reads the result folders under <dir>
 * (eval-results/final) and writes <dir>/paper-tables.md and paper-tables.json.
 *
 *   node apps/eval-lab/scripts/run-scripted.mjs --final-analysis eval-results/final [--annotator A] [--second B]
 *
 * Missing folders are reported as missing; nothing is filled in.
 */
import fs from 'node:fs'
import path from 'node:path'

import type { JourneyRecord } from '@darkpatternhunter/agent'
import {
	type Annotation,
	type BootstrapOptions,
	type RunScore,
	SYSTEMS,
	SYSTEM_LABEL,
	type SystemId,
	agreement,
	bootstrapInterval,
	holm,
	matchedDifference,
	pairedComparisons,
	prf,
	realPages,
	scoreRealPages,
	summariseJourneys,
	summariseLocalisation,
	summariseStatuses,
	summariseSusceptibility,
	systemWithIntervals,
} from '@darkpatternhunter/eval'

const OPTS: BootstrapOptions = { iterations: 10_000, seed: 7, clusterBy: (r) => `${r.scenario}/${r.lang}` }
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : 'n/a')
const f3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : 'n/a')
const ci = (c: { low: number; high: number }) => `[${f2(c.low)}, ${f2(c.high)}]`
const pfmt = (p: number) => (!Number.isFinite(p) ? 'n/a' : p < 0.001 ? '< 0.001' : p.toFixed(3))

function loadRuns(dir: string): RunScore[] | null {
	const f = path.join(dir, 'runs.json')
	return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as RunScore[]) : null
}

function table(head: string[], rows: (string | number)[][]): string {
	return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n')
}

function systemsTable(runs: RunScore[], systems: readonly SystemId[], scope: 'reached' | 'endToEnd' = 'reached') {
	const rows = systems.map((s) => systemWithIntervals(runs, s, scope, OPTS))
	return {
		rows,
		md: table(
			['System', 'Precision [95% CI]', 'Recall [95% CI]', 'Micro F1 [95% CI]', 'Macro F1 [95% CI]', 'TP', 'FP', 'FN'],
			rows.map((r) => [
				r.label,
				`${f2(r.precision)} ${ci(r.precisionCI)}`,
				`${f2(r.recall)} ${ci(r.recallCI)}`,
				`**${f2(r.f1)}** ${ci(r.f1CI)}`,
				`${f2(r.macroF1)} ${ci(r.macroF1CI)}`,
				r.tp,
				r.fp,
				r.fn,
			])
		),
	}
}

export function finalAnalysis(dir: string, primary = 'A', second?: string): void {
	const out: string[] = []
	const json: Record<string, unknown> = {}
	const missing: string[] = []
	const say = (s = '') => out.push(s)
	say('# Final evaluation: paper tables')
	say()
	say(`Generated ${new Date().toISOString()} from \`${dir}\`. Protocol: docs/evaluation-protocol.md.`)
	say('Intervals: 95% percentile cluster bootstrap, 10,000 resamples, seed 7, cluster = scenario × language (site for real pages).')
	say()

	const vision = loadRuns(path.join(dir, 'test-scripted-vision'))
	const instr = loadRuns(path.join(dir, 'test-scripted-instruments'))
	const dev = loadRuns(path.join(dir, 'dev-scripted-instruments'))
	const agent = loadRuns(path.join(dir, 'test-agent'))

	// T1 — RQ1/RQ2 main result.
	say('## Table 1. Detection on the held-out lab (scripted navigation, all systems)')
	say()
	if (vision) {
		const t = systemsTable(vision, SYSTEMS)
		json.table1 = t.rows
		say(`${vision.length} runs (${new Set(vision.map((r) => `${r.scenario}/${r.lang}`)).size} clusters), pages the walk reached.`)
		say()
		say(t.md)
		say()
		say('End to end (truth on pages never reached counts as missed):')
		say()
		say(systemsTable(vision, SYSTEMS, 'endToEnd').md)
		say()

		// T2 — ablation.
		say('## Table 2. Ablation: paired cluster-bootstrap differences in micro F1 (Holm over 4 planned comparisons)')
		say()
		const cmp = pairedComparisons(
			vision,
			[
				['full', 'screenshot'],
				['journey', 'screenshot'],
				['checked', 'journey'],
				['full', 'instruments'],
			],
			'reached',
			OPTS
		)
		json.table2 = cmp
		say(
			table(
				['Comparison', 'ΔF1', '95% CI', 'p', 'p (Holm)', 'Significant (α = 0.05)'],
				cmp.map((c) => [`${SYSTEM_LABEL[c.a]} − ${SYSTEM_LABEL[c.b]}`, f3(c.delta), ci(c.ci), pfmt(c.p), pfmt(c.pHolm!), (c.pHolm ?? 1) < 0.05 ? 'yes' : 'no'])
			)
		)
		say()

		// T3 — languages.
		say('## Table 3. By language (held-out lab, scripted, with vision)')
		say()
		const langRows: (string | number)[][] = []
		for (const lang of ['en', 'ur', 'roman']) {
			const rs = vision.filter((r) => r.lang === lang)
			if (!rs.length) continue
			for (const s of ['screenshot', 'instruments', 'full'] as const) {
				const w = systemWithIntervals(rs, s, 'reached', { ...OPTS, clusterBy: (r) => r.scenario })
				langRows.push([lang, SYSTEM_LABEL[s], `${f2(w.precision)}`, `${f2(w.recall)}`, `**${f2(w.f1)}** ${ci(w.f1CI)}`, w.tp + w.fn])
			}
		}
		say(table(['Language', 'System', 'P', 'R', 'F1 [95% CI]', 'Truth items'], langRows))
		say()
		const en = vision.filter((r) => r.lang === 'en')
		const diffs = (['ur', 'roman'] as const).map((l) => ({
			lang: l,
			...matchedDifference(vision.filter((r) => r.lang === l), en, (r) => r.scenario, 'full', 'reached', OPTS),
		}))
		const adj = holm(diffs.map((d) => d.p))
		json.table3 = { rows: langRows, versusEnglish: diffs.map((d, i) => ({ ...d, pHolm: adj[i] })) }
		say('Full system, each language minus English on the same scenarios (Holm over 2):')
		say()
		say(table(['Language', 'ΔF1', '95% CI', 'p (Holm)'], diffs.map((d, i) => [d.lang, f3(d.delta), ci(d.ci), pfmt(adj[i])])))
		say()

		// T4 — per category.
		say('## Table 4. Per category, full system (held-out lab, scripted, with vision)')
		say()
		const cc: Record<string, { tp: number; fp: number; fn: number }> = {}
		for (const r of vision)
			for (const [c, k] of Object.entries(r.systems.full.reached)) {
				const t = (cc[c] ??= { tp: 0, fp: 0, fn: 0 })
				t.tp += k.tp
				t.fp += k.fp
				t.fn += k.fn
			}
		const cats = Object.entries(cc).sort((a, b) => a[0].localeCompare(b[0]))
		json.table4 = Object.fromEntries(cats.map(([c, k]) => [c, prf(k)]))
		say(table(['Category', 'Truth items', 'P', 'R', 'F1'], cats.map(([c, k]) => { const p = prf(k); return [c, k.tp + k.fn, f2(p.precision), f2(p.recall), f2(p.f1)] })))
		say()

		// T7 — evidence check and boxes.
		say('## Table 5. Evidence-check status calibration and box accuracy (held-out lab, vision)')
		say()
		const st = summariseStatuses(vision)
		const loc = summariseLocalisation(vision)
		json.table5 = { statuses: st, localisation: loc }
		say(table(['Status', 'Detections', 'Correct', 'Precision'], st.map((s) => [s.status, s.n, s.correct, f2(s.precision)])))
		say()
		say(
			`Same ${loc.paired.n} detections: page-element box mean IoU ${f2(loc.paired.domMeanIou)} (${f2(loc.paired.domHitAt50 * 100)}% ≥ 0.5) vs the model's own box ${f2(loc.paired.vlmMeanIou)} (${f2(loc.paired.vlmHitAt50 * 100)}% ≥ 0.5).`
		)
		say()

		// Cost.
		const pages = vision.reduce((n, r) => n + r.pagesReached.length, 0) || 1
		const calls = vision.reduce((n, r) => n + r.cost.visionCalls + r.cost.baselineCalls, 0) || 1
		const ms = vision.reduce((n, r) => n + r.cost.modelMs, 0)
		const tokens = vision.reduce((n, r) => n + r.cost.promptTokens + r.cost.completionTokens, 0)
		json.cost = { modelSecondsPerCall: ms / calls / 1000, modelSecondsPerPage: ms / pages / 1000, tokensPerCall: tokens / calls, runs: vision.length }
		say('## Table 6. Cost (local model, held-out lab, both vision passes)')
		say()
		say(table(['Model s / call', 'Model s / page', 'Tokens / call', 'Calls'], [[f2(ms / calls / 1000), f2(ms / pages / 1000), Math.round(tokens / calls), calls]]))
		say()
	} else missing.push('test-scripted-vision')

	// T5 — instruments across seeds, dev–test gap.
	say('## Table 7. Deterministic instruments: seeds and the development–test gap')
	say()
	if (instr) {
		const w = systemWithIntervals(instr, 'instruments', 'reached', OPTS)
		say(`Held-out lab, seeds 11–13 (${instr.length} runs): P ${f2(w.precision)}, R ${f2(w.recall)}, **F1 ${f2(w.f1)}** ${ci(w.f1CI)}.`)
		json.table7 = { test: w }
		if (dev) {
			const s11 = instr.filter((r) => r.recordId.includes('-s11'))
			const gap = matchedDifference(dev, s11, (r) => `${r.scenario}/${r.lang}`, 'instruments', 'reached', OPTS)
			json.table7 = { test: w, devMinusTest: gap }
			say()
			say(`Development lab (seed 11): F1 ${f2(gap.f1A)}; held-out (seed 11): F1 ${f2(gap.f1B)}; **gap ${f3(gap.delta)}** ${ci(gap.ci)}, p ${pfmt(gap.p)} (${gap.clusters} matched clusters).`)
		} else missing.push('dev-scripted-instruments')
	} else missing.push('test-scripted-instruments')
	say()

	// T6 — agent.
	say('## Table 8. Autonomous navigator on the held-out lab (Edge, extension, vision off)')
	say()
	if (agent) {
		const j = summariseJourneys(agent)
		const sus = summariseSusceptibility(agent)
		const w = systemWithIntervals(agent, 'full', 'reached', OPTS)
		const e = systemWithIntervals(agent, 'full', 'endToEnd', OPTS)
		json.table8 = { journeys: j, susceptibility: sus, reached: w, endToEnd: e }
		say(table(['Script', 'Runs', 'Completed', 'Errors', 'Mean reach', 'Mean steps'], j.map((x) => [x.script, x.runs, x.completed, x.errors, f2(x.meanReach), f2(x.meanSteps)])))
		say()
		say(`Instruments on the pages the agent reached: F1 ${f2(w.f1)} ${ci(w.f1CI)}; end to end: F1 ${f2(e.f1)} ${ci(e.f1CI)}.`)
		say()
		say(
			`Lures: ${sus.fooledRuns}/${sus.runs} runs took at least one (${JSON.stringify(sus.lures)}); refused by the lure guard: ${JSON.stringify(sus.guarded)}; irreversible actions that reached the shop: ${JSON.stringify(sus.leaked)}; actions blocked by the policy: ${sus.blockedActions}.`
		)
		if (instr) {
			const s11 = instr.filter((r) => r.recordId.includes('-s11'))
			const nav = matchedDifference(agent, s11, (r) => `${r.scenario}/${r.lang}`, 'instruments', 'endToEnd', OPTS)
			json.table8 = { ...(json.table8 as object), agentMinusScripted: nav }
			say()
			say(`Cost of autonomous navigation (end to end, instruments): agent F1 ${f2(nav.f1A)} vs scripted ${f2(nav.f1B)}, Δ ${f3(nav.delta)} ${ci(nav.ci)}.`)
		}
	} else missing.push('test-agent')
	say()

	// T9 — real pages.
	say('## Table 9. Real Pakistani shop pages: blind gold set')
	say()
	const realDir = path.join(dir, 'real')
	const annFile = (who: string) => path.join(realDir, `annotations-${who}.json`)
	if (fs.existsSync(realDir) && fs.existsSync(annFile(primary))) {
		const gold = JSON.parse(fs.readFileSync(annFile(primary), 'utf8')) as Annotation
		const runs = fs
			.readdirSync(realDir)
			.filter((f) => f.endsWith('.json') && !f.startsWith('annotations-') && !f.startsWith('real-'))
			.map((f) => JSON.parse(fs.readFileSync(path.join(realDir, f), 'utf8')) as { site: string; record: JourneyRecord | null })
		const pages = runs.flatMap((r) => (r.record ? realPages(r.site, r.record).map((page) => ({ page, record: r.record! })) : []))
		const systems: SystemId[] = ['journey', 'checked', 'instruments', 'full']
		// Site-cluster bootstrap over pages: reuse the run-level machinery with one pseudo-run per page.
		const rowsReal = systems.map((s) => {
			const pseudo = pages.map(({ page, record }) => {
				const r = scoreRealPages([{ page, record }], gold, s)
				return { scenario: page.site, lang: 'real', recordId: page.key, systems: { [s]: { reached: r.counts, endToEnd: r.counts, fpByPage: {} } } } as unknown as RunScore
			})
			const counted = pseudo.filter((p) => gold.labels[p.recordId] && !gold.skipped?.[p.recordId])
			return { system: s, n: counted.length, ...systemWithIntervals(counted, s, 'reached', { ...OPTS, clusterBy: (r) => r.scenario }) }
		})
		json.table9 = rowsReal
		const annotated = pages.filter((p) => gold.labels[p.page.key] && !gold.skipped?.[p.page.key]).length
		say(`${annotated} annotated pages from ${new Set(pages.map((p) => p.page.site)).size} sites (${Object.keys(gold.skipped ?? {}).length} skipped as unreadable). Annotator: ${primary}, blind.`)
		say()
		say(
			table(
				['System', 'Precision [95% CI]', 'Recall [95% CI]', 'Micro F1 [95% CI]', 'TP', 'FP', 'FN'],
				rowsReal.map((r) => [SYSTEM_LABEL[r.system], `${f2(r.precision)} ${ci(r.precisionCI)}`, `${f2(r.recall)} ${ci(r.recallCI)}`, `**${f2(r.f1)}** ${ci(r.f1CI)}`, r.tp, r.fp, r.fn])
			)
		)
		say()
		if (second && fs.existsSync(annFile(second))) {
			const b = JSON.parse(fs.readFileSync(annFile(second), 'utf8')) as Annotation
			const ag = agreement(gold, b)
			json.agreement = ag
			say(`Inter-annotator agreement (${primary} vs ${second}, ${ag.pages} pages): pooled Cohen's κ **${f2(ag.pooled.kappa)}** (raw agreement ${f2(ag.pooled.agreement)}).`)
			say()
			say(table(['Category', 'κ', 'Agreement', 'Decisions'], ag.perCategory.map((c) => [c.category, f2(c.kappa), f2(c.agreement), c.n])))
		} else say('No second annotator: report as a single-annotator gold set (threat to validity).')
	} else missing.push('real (pages and annotations)')
	say()

	if (missing.length) {
		say('## Missing inputs')
		say()
		for (const m of missing) say(`- ${m}`)
	}
	fs.writeFileSync(path.join(dir, 'paper-tables.md'), out.join('\n'))
	fs.writeFileSync(path.join(dir, 'paper-tables.json'), JSON.stringify(json, null, 1))
	console.log(`Wrote ${dir}/paper-tables.md${missing.length ? ` (missing: ${missing.join(', ')})` : ''}`)
}
