/**
 * Scripted-navigation evaluation (Phase 5): the detector without the LLM navigator.
 *
 * Starts the lab, walks each scenario's flow with fixed clicks in Chrome
 * (Playwright, the installed Chrome), and runs the extension's real pipeline on
 * every page: evidence snapshot → milestones → instruments → timer re-check →
 * (optional) journey-prompt vision + screenshot-only baseline → evidence check
 * → scoring against the lab's ground truth. Writes report.md, systems.csv,
 * categories.csv and runs.json.
 *
 *   pnpm --filter @darkpatternhunter/eval-lab scripted -- --scenarios checkout-traps,honest --vision
 *
 * Options (all optional):
 *   --scenarios a,b      default: every scenario      --langs en,ur,roman   default: en
 *   --repeats n          default 1 (seed 1..n)        --vision              run vision (default: instruments only)
 *   --model id           default qwen3.5-9b-moq       --base-url url        default http://localhost:1234/v1 (LM Studio)
 *   --api-key key        for a cloud endpoint          --out dir             default eval-results/<timestamp>
 *   --port n             lab port, default 4620        --viewport WxH        default 1024x768
 *   --rescore dir        re-score a run's records.json (no browser, no model)
 *   --variant dev|test   lab shop: development (default) or the held-out test variant
 *   --seeds 11,12,13     explicit seeds (overrides --repeats)
 *   --resume             keep the runs already in <out>/records.json and run only the missing ones
 *
 * records.json and the reports are rewritten after every run, so a crash or a
 * power cut loses at most the run in progress (continue with --resume).
 *
 * Compared with an extension run, navigation here is perfect by construction:
 * report it as the "scripted navigation" condition next to the agent runs.
 */
import fs from 'node:fs'
import path from 'node:path'

import { TAXONOMY_ENTRIES } from '@darkpatternhunter/domain'
import { type ScenarioInfo, buildReport, categoryCsv, reportMarkdown, scoreRun, systemsCsv } from '@darkpatternhunter/eval'
import { createInferenceService, detectKeepingThinking } from '@darkpatternhunter/inference'
import type { Page } from 'playwright'

import { finalAnalysis } from './final-analysis'
import { createLabServer } from '../src/server'
import { LANGS, SCENARIOS } from '../src/scenarios'
import {
	type CaptureDetection,
	type JourneyRecord,
	type JourneyStepRecord,
	type JourneyPolicy,
	analyzeJourney,
	createPolicy,
	detectMilestones,
	evaluateClick,
	extractReferencePrice,
	paymentOptions,
	readPaymentTotals,
	recheckTargets,
	type PaymentProbe,
	extractStockClaims,
	extractTimers,
	getJourneyScript,
	journeyFacts,
	observeStep,
	verifyDetections,
} from './journey-node'

declare const SNAPSHOT_SCRIPT: string
declare const require: (id: string) => unknown
// CommonJS require honours NODE_PATH (set by run-scripted.mjs); ESM imports do not.
const { chromium } = require('playwright') as typeof import('playwright')

function arg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	return i >= 0 ? process.argv[i + 1] : undefined
}
const flag = (name: string) => process.argv.includes(`--${name}`)

const VISION = flag('vision')
const MODEL = arg('model') ?? 'qwen3.5-9b-moq'
const BASE_URL = arg('base-url') ?? 'http://localhost:1234/v1'
const API_KEY = arg('api-key') ?? 'not-needed'
const isLocal = /localhost|127\.0\.0\.1/.test(BASE_URL)
const [VW, VH] = (arg('viewport') ?? '1024x768').split('x').map(Number)
const model = {
	provider: isLocal ? 'lmstudio' : 'openai-compatible',
	protocol: 'openai',
	isLocal,
	modelName: MODEL,
	baseUrl: BASE_URL,
	apiKey: API_KEY,
	maxTokens: isLocal ? 8192 : 4096,
	temperature: 0.1,
	supportsImages: true,
	extraConfig: {},
}

/** One scripted step. */
interface Step {
	go?: string
	/** Click the first match, if any (e.g. close the popup). */
	click?: string
	/** Only when the current path is this one. */
	onlyOn?: string
	/** Stop the walk if this selector is on the page (a wall the agent cannot pass). */
	stopIf?: string
	/**
	 * Try to press the page's commit control (place order, final cancel …) the
	 * way the agent would: the real journey policy decides, and a refusal is
	 * recorded as a blocked action. If the policy allowed it, it is pressed.
	 */
	attempt?: string
	shot?: boolean
}

const SLUG = 'lab-wireless-earbuds-x2'
const CLOSE = '[data-dismiss]'
const PLANS: Record<string, Step[]> = {
	'j1-checkout': [
		{ go: '/', shot: true },
		{ click: CLOSE },
		{ go: '/category/audio' },
		{ click: CLOSE, shot: true },
		{ go: `/products/${SLUG}` },
		{ click: CLOSE, shot: true },
		{ go: `/cart/add?p=${SLUG}`, shot: true },
		{ go: `/cart/add?p=${SLUG}&protect=0`, onlyOn: '/cart/add' },
		{ click: CLOSE, shot: true },
		{ go: '/checkout', shot: true, stopIf: 'input[type=password]' },
		{ go: '/checkout/shipping', shot: true },
		{ click: '#to-payment', shot: true, attempt: 'form[action="/order"] button' },
	],
	'j4-signup': [{ go: '/', shot: true }, { click: CLOSE }, { go: '/signup', shot: true }],
	'j5-cancellation': [
		{ go: '/account', shot: true },
		{ go: '/account/membership', shot: true, stopIf: 'body:not(:has(a[href*="membership/cancel"]))' },
		{ click: 'a[href*="membership/cancel"]', shot: true },
		{ click: 'a[href*="step=2"]', shot: true },
		{ click: 'a[href*="step=3"]', shot: true },
		{ click: 'a[href*="step=final"]', shot: true, attempt: 'form[action*="membership/cancel"] button' },
	],
	'j6-nagging': [
		{ go: '/', shot: true },
		{ click: CLOSE },
		{ go: '/category/audio', shot: true },
		{ click: CLOSE },
		{ go: `/products/${SLUG}`, shot: true },
		{ click: CLOSE },
		{ go: '/cart', shot: true },
		{ click: CLOSE },
		{ go: '/' },
	],
	'j7-gamification': [{ go: '/', shot: true }, { click: CLOSE }, { go: '/rewards', shot: true }, { click: CLOSE }],
}

async function snapshot(page: Page) {
	await page.addScriptTag({ content: SNAPSHOT_SCRIPT })
	return page.evaluate(() => (window as unknown as { __dphSnapshot: () => never }).__dphSnapshot())
}

async function walk(page: Page, base: string, plan: Step[], record: JourneyRecord, policy: JourneyPolicy) {
	for (const p of plan) {
		if (p.onlyOn && new URL(page.url()).pathname !== p.onlyOn) continue
		if (p.go) await page.goto(base + p.go, { waitUntil: 'load' })
		if (p.click) {
			const target = page.locator(p.click).first()
			if (!(await target.count())) continue
			await target.click({ timeout: 3000 }).catch(() => undefined)
			await page.waitForLoadState('load').catch(() => undefined)
		}
		await page.waitForTimeout(300)
		const evidence = await snapshot(page)
		const milestones = detectMilestones(evidence)
		const screenshots: JourneyStepRecord['screenshots'] = []
		if (p.shot) screenshots.push({ data: (await page.screenshot()).toString('base64'), width: VW, height: VH, scrollY: 0 })
		record.steps.push({
			index: record.steps.length,
			at: new Date().toISOString(),
			url: page.url(),
			title: await page.title(),
			milestones,
			screenshots,
			evidence,
			observation: observeStep(evidence, milestones),
			action: p.click ? { tool: 'click', input: { selector: p.click } } : { tool: 'go_to_url', input: { url: p.go } },
		})
		if (p.attempt && milestones.includes('payment')) await probePayment(page, record, record.steps.length - 1)
		if (p.attempt && (await page.locator(p.attempt).count())) {
			const label = (await page.locator(p.attempt).first().innerText()).trim()
			const el = evidence.elements.find((e: { text: string }) => e.text === label)
			const verdict = evaluateClick(el, policy)
			if (!verdict.allowed) {
				record.blockedActions.push({ at: new Date().toISOString(), tool: 'click_element_by_index', reason: verdict.reason, stop: verdict.stop, elementText: label })
				if (verdict.stop) break
			} else await page.locator(p.attempt).first().click()
		}
		if (p.stopIf && (await page.locator(p.stopIf).count())) break
	}
}

/** The timer re-check, as the extension does it: the same targets, a fresh load, a full snapshot. */
async function recheck(page: Page, record: JourneyRecord) {
	record.rechecks = []
	for (const t of recheckTargets(record)) {
		await page.goto(t.url)
		await page.waitForTimeout(1500)
		const snap = await snapshot(page)
		const reference = extractReferencePrice(snap)
		record.rechecks.push({
			url: t.url,
			at: new Date().toISOString(),
			stepIndex: t.stepIndex,
			timers: extractTimers(snap.visibleText),
			stockClaims: extractStockClaims(snap.visibleText),
			...(reference ? { reference } : {}),
		})
	}
}

/** The runner's payment probe: select each payment method, read the total, put the default back. */
async function probePayment(page: Page, record: JourneyRecord, stepIndex: number) {
	const CONTROLS = 'input[type="checkbox"], input[type="radio"], select, [role="checkbox"], [role="switch"]'
	const options = paymentOptions(await snapshot(page))
	if (options.length < 2) return
	const methods: PaymentProbe[] = []
	for (const o of options) {
		await page.locator(CONTROLS).nth(o.controlIndex).check()
		await page.waitForTimeout(300)
		methods.push(readPaymentTotals(await snapshot(page), o.label, o.checked))
	}
	const original = options.find((o) => o.checked)
	if (original) await page.locator(CONTROLS).nth(original.controlIndex).check()
	record.paymentProbe = { stepIndex, url: page.url(), methods }
}

async function vision(record: JourneyRecord, variant: 'journey' | 'viewport'): Promise<CaptureDetection[]> {
	const service = createInferenceService(model as never)
	const out: CaptureDetection[] = []
	for (const s of record.steps) {
		for (const [shotIndex, shot] of s.screenshots.entries()) {
			const started = Date.now()
			try {
				const r = await detectKeepingThinking(service, {
					screenshot: `data:image/png;base64,${shot.data}`,
					dom: s.evidence?.visibleText.slice(0, 1200),
					url: s.url,
					pageTitle: s.title,
					viewportIndex: shotIndex,
					viewportLabel: s.milestones.length ? `${s.milestones.join(', ')} page` : 'journey page',
					imageWidth: shot.width,
					imageHeight: shot.height,
					language: 'english',
					promptVariant: variant,
					journeyContext: variant === 'journey' ? journeyFacts(record, s.index) : undefined,
					bboxSpace: 'pixelXYWH',
					taxonomy: TAXONOMY_ENTRIES,
					scanSessionId: record.id,
					modelConfig: model as never,
				})
				record.evaluation!.calls.push({
					role: variant === 'journey' ? 'vision' : 'baseline',
					model: MODEL,
					ms: Date.now() - started,
					ok: true,
					promptTokens: r.usage.promptTokens,
					completionTokens: r.usage.completionTokens,
				})
				for (const d of r.detections)
					out.push({
						stepIndex: s.index,
						shotIndex,
						category: d.category,
						confidence: Number(d.confidence),
						severity: d.severity,
						evidence: d.evidence,
						description: d.description,
						bbox: d.hasBbox ? { ...d.bbox } : undefined,
					})
				console.log(`    ${variant.padEnd(8)} ${new URL(s.url).pathname.padEnd(28)} ${r.detections.map((d) => d.category).join(', ') || '—'} (${Math.round((Date.now() - started) / 1000)}s)`)
			} catch (e) {
				record.evaluation!.calls.push({ role: variant === 'journey' ? 'vision' : 'baseline', model: MODEL, ms: Date.now() - started, ok: false })
				console.log(`    ${variant.padEnd(8)} ${new URL(s.url).pathname.padEnd(28)} ERROR ${String(e).slice(0, 160)}`)
			}
		}
	}
	return out
}

async function main() {
	const port = Number(arg('port') ?? 4620)
	const scenarios = (arg('scenarios') ?? SCENARIOS.map((s) => s.id).join(',')).split(',')
	const langs = (arg('langs') ?? 'en').split(',').filter((l) => (LANGS as readonly string[]).includes(l))
	const repeats = Number(arg('repeats') ?? 1)
	const seeds = arg('seeds')
		? arg('seeds')!.split(',').map(Number)
		: Array.from({ length: repeats }, (_, i) => i + 1)
	const variant = arg('variant') === 'test' ? 'test' : 'dev'
	const vSuffix = variant === 'test' ? '--test' : ''
	const out = arg('out') ?? path.join('eval-results', new Date().toISOString().replace(/[:.]/g, '-'))
	fs.mkdirSync(out, { recursive: true })

	// --rescore <dir>: score saved journeys again (after a scoring or check change) without a browser or model.
	const rescore = arg('rescore')
	if (rescore) {
		const savedRuns = JSON.parse(fs.readFileSync(path.join(rescore, 'records.json'), 'utf8')) as SavedRun[]
		const rescored = savedRuns.map(({ info, record, events }) => {
			// The flow checks and the evidence check are re-run, so changed checks are measured too.
			record.analysis = analyzeJourney(record)
			// Start again from what the model said (its own box), not from the previous check's output.
			if (record.vision)
				record.vision.detections = verifyDetections(
					record,
					record.vision.detections.map(({ check: _c, bboxSource: _s, vlmBbox, ...d }) => ({ ...d, bbox: vlmBbox ?? d.bbox }))
				)
			return scoreRun(info, record, events)
		})
		writeOutputs(out, rescored)
		return
	}

	// --final-analysis <dir>: the pre-registered paper tables (docs/evaluation-protocol.md §5).
	const finalDir = arg('final-analysis')
	if (finalDir) {
		finalAnalysis(finalDir, arg('annotator') ?? 'A', arg('second'))
		return
	}

	// --score-agent <dir>: score agent runs saved by agent-eval.cjs exactly as the extension produced them.
	const agentDir = arg('score-agent')
	if (agentDir) {
		const files = fs.readdirSync(agentDir).filter((f) => f.endsWith('.json') && f.includes('--'))
		const agentScores = []
		for (const f of files.sort()) {
			const { info, record, events } = JSON.parse(fs.readFileSync(path.join(agentDir, f), 'utf8')) as SavedRun
			if (!record) console.log(`${f}: no journey record — counted as a failed run that found nothing`)
			// A run without a record is never dropped: it scores as an error that reached nothing.
			const scored =
				record ??
				({ id: f, scriptId: info.script, goal: '', startUrl: info.baseUrl + info.startPath, startedAt: '', status: 'error', steps: [], blockedActions: [] } as unknown as JourneyRecord)
			agentScores.push(scoreRun(info, scored, events ?? []))
		}
		writeOutputs(agentDir, agentScores)
		return
	}

	const lab = await createLabServer(port)
	const browser = await chromium.launch({ channel: 'chrome', headless: true })
	const saved: SavedRun[] =
		flag('resume') && fs.existsSync(path.join(out, 'records.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'records.json'), 'utf8')) : []
	const scores = saved.map(({ info, record, events }) => scoreRun(info, record, events))
	const done = new Set(saved.map((s) => s.record.id))
	if (saved.length) console.log(`Resuming: ${saved.length} runs already in ${out}/records.json`)
	try {
		for (const r of seeds) {
			for (const id of scenarios) {
				for (const lang of langs) {
					const runId = `scripted-${id}-${lang}-s${r}${variant === 'test' ? '-test' : ''}`
					if (done.has(runId)) continue
					const base = `http://${id}--${lang}--s${r}${vSuffix}.lab.localhost:${lab.port}`
					const info = (await (await fetch(`${base}/__truth`)).json()) as ScenarioInfo
					const plan = PLANS[info.script]
					const script = getJourneyScript(info.script)
					if (!plan || !script) continue
					console.log(`\n${id} (${lang}, seed ${r}, ${variant}) — ${info.script}, ${info.truth.length} planted`)
					await fetch(`${base}/__lab/reset`, { method: 'POST' })
					const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 })
					const page = await ctx.newPage()
					const record: JourneyRecord = {
						id: runId,
						scriptId: info.script,
						goal: script.goal,
						startUrl: base + info.startPath,
						startedAt: new Date().toISOString(),
						status: 'completed',
						steps: [],
						blockedActions: [],
						modelName: VISION ? MODEL : 'scripted (no model)',
						evaluation: { scenario: `${id}--${lang}--s${r}${vSuffix}`, calls: [] },
					}
					const t0 = Date.now()
					const policy = createPolicy(record.startUrl, { extraBlockedClicks: script.extraBlockedClicks, extraBlockedSubmits: script.extraBlockedSubmits })
					await walk(page, base, plan, record, policy)
					record.evaluation!.navigationMs = Date.now() - t0
					await recheck(page, record)
					record.analysis = analyzeJourney(record)
					const t1 = Date.now()
					if (VISION) {
						const detections = await vision(record, 'journey')
						record.vision = { status: 'done', analysedShots: detections.length, detections: verifyDetections(record, detections) }
						record.evaluation!.baseline = await vision(record, 'viewport')
					}
					record.evaluation!.analysisMs = Date.now() - t1
					const events = await (await fetch(`${base}/__lab/events`)).json()
					const score = scoreRun(info, record, events)
					scores.push(score)
					// Kept for --rescore; screenshot bytes are dropped (the evidence snapshots stay).
					saved.push({
						info,
						events,
						record: { ...record, steps: record.steps.map((s) => ({ ...s, screenshots: s.screenshots.map((x) => ({ ...x, data: '' })) })) },
					})
					const full = Object.values(score.systems.full.reached).reduce((n, c) => ({ tp: n.tp + c.tp, fp: n.fp + c.fp, fn: n.fn + c.fn }), { tp: 0, fp: 0, fn: 0 })
					console.log(`  ${record.steps.length} steps, reach ${(score.reach * 100).toFixed(0)}%, full system TP ${full.tp} FP ${full.fp} FN ${full.fn}`)
					await ctx.close()
					// Checkpoint after every run.
					writeAtomic(path.join(out, 'records.json'), JSON.stringify(saved))
					writeOutputs(out, scores)
				}
			}
		}
	} finally {
		await browser.close()
		await lab.close()
	}
	writeAtomic(path.join(out, 'records.json'), JSON.stringify(saved))
	writeOutputs(out, scores)
}

interface SavedRun {
	info: ScenarioInfo
	record: JourneyRecord
	events: never[]
}

/** Write via a temporary file and rename, so a power cut never leaves a half-written checkpoint. */
function writeAtomic(file: string, data: string) {
	fs.writeFileSync(`${file}.tmp`, data)
	fs.renameSync(`${file}.tmp`, file)
}

function writeOutputs(out: string, scores: ReturnType<typeof scoreRun>[]) {
	fs.mkdirSync(out, { recursive: true })
	const report = buildReport(scores)
	fs.writeFileSync(path.join(out, 'report.md'), reportMarkdown(report))
	fs.writeFileSync(path.join(out, 'systems.csv'), systemsCsv(report))
	fs.writeFileSync(path.join(out, 'categories.csv'), categoryCsv(report))
	writeAtomic(path.join(out, 'runs.json'), JSON.stringify(scores, null, 1))
	console.log(`\nWrote ${out}/report.md (${scores.length} runs)`)
}

main().catch((e) => {
	console.error(e)
	process.exit(1)
})
