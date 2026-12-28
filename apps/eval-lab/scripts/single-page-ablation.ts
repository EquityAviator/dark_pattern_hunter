/**
 * Single-page analysis ablation on the DEVELOPMENT lab (the held-out test lab
 * stays unseen): the same extension build analyses the same pages twice,
 *   - screenshot: the earlier whole-screenshot prompt,
 *   - marks:      numbered DOM elements (Page Agent evidence) + verifier,
 * through the collection queue, and each saved entry is scored per page by
 * category against the lab's planted truth (page-scope items, English).
 *
 *   node apps/eval-lab/scripts/single-page-ablation.ts <extension-dist> <out-dir> [modes=marks,screenshot]
 *
 * Needs Microsoft Edge and a model:
 *   - default: LM Studio serving DPH_MODEL;
 *   - cloud: set DPH_BASE_URL (OpenAI-compatible), DPH_API_KEY_FILE (a file kept
 *     outside the repo) and DPH_MODEL; DPH_VISION=false for a text-only model.
 * DPH_LAB_PORT changes the lab port. The key is never logged or saved.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { labPageOf, type LabPageKey, type TruthItem } from '../../../packages/eval/src/truth.ts'
import { createLabServer, DEFAULT_PORT } from '../src/server.ts'
import { SCENARIOS, scenarioHost, scenarioTruth } from '../src/scenarios.ts'

const require = createRequire(import.meta.url)
const { chromium } = require(path.resolve('node_modules/playwright')) as typeof import('playwright')

const [EXT, OUT, MODES = 'marks,screenshot'] = process.argv.slice(2)
if (!EXT || !OUT) throw new Error('usage: single-page-ablation.ts <extension-dist> <out-dir> [modes]')
const MODEL = process.env.DPH_MODEL ?? 'qwen3.5-9b-moq'
const BASE_URL = process.env.DPH_BASE_URL
const API_KEY = process.env.DPH_API_KEY_FILE ? fs.readFileSync(process.env.DPH_API_KEY_FILE, 'utf8').trim() : undefined
const VISION = process.env.DPH_VISION !== 'false'
const LAB_PORT = Number(process.env.DPH_LAB_PORT ?? DEFAULT_PORT)

/** The extension's `dph-ai-settings` record for this run. */
function aiSettings() {
	const models = [{ id: MODEL, vision: VISION, tools: true, reasoning: true, source: 'api' }]
	const providerId = BASE_URL ? 'custom-eval' : 'lmstudio'
	return {
		version: 2,
		mode: BASE_URL ? 'cloud' : 'local',
		active: { providerId, modelId: MODEL },
		providers: { [providerId]: { models, lastModel: MODEL, ...(API_KEY ? { apiKey: API_KEY } : {}) } },
		customProviders: BASE_URL ? [{ id: providerId, name: 'Evaluation API', baseUrl: BASE_URL, protocol: 'openai', kind: 'cloud', keyRequired: !!API_KEY }] : [],
	}
}
/** Pages that render the same without earlier steps (no cart or login state). */
const STATIC_PAGES: readonly LabPageKey[] = ['home', 'listing', 'product', 'signup', 'rewards']
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a)

interface Target {
	url: string
	scenario: string
	page: LabPageKey
	truth: TruthItem[]
}

async function findTargets(port: number): Promise<Target[]> {
	const browser = await chromium.launch({ channel: 'msedge', headless: true })
	const page = await browser.newPage()
	const targets: Target[] = []
	try {
		for (const def of SCENARIOS) {
			const truth = scenarioTruth(def, 'en', 'dev').filter((t) => t.scope === 'page' && STATIC_PAGES.includes(t.page))
			const pages = def.id === 'honest' ? ['home', 'listing', 'product'] : [...new Set(truth.map((t) => t.page))]
			if (!pages.length) continue
			const origin = `http://${scenarioHost(def.id, 'en', 0, 'dev')}:${port}`
			// Find a listing and a product URL from the home page.
			await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' })
			const links = await page.$$eval('a[href]', (as) => as.map((a) => (a as HTMLAnchorElement).href))
			const urlFor: Partial<Record<LabPageKey, string>> = { home: `${origin}/` }
			for (const l of links) {
				const p = labPageOf(l)
				if (p && !urlFor[p]) urlFor[p] = l
			}
			if (!urlFor.product && urlFor.listing) {
				await page.goto(urlFor.listing, { waitUntil: 'domcontentloaded' })
				const more = await page.$$eval('a[href*="/products/"]', (as) => as.map((a) => (a as HTMLAnchorElement).href))
				if (more[0]) urlFor.product = more[0]
			}
			urlFor.signup ??= `${origin}/signup`
			urlFor.rewards ??= `${origin}/rewards`
			for (const p of pages as LabPageKey[]) {
				const url = urlFor[p]
				if (url) targets.push({ url, scenario: def.id, page: p, truth: truth.filter((t) => t.page === p) })
			}
		}
	} finally {
		await browser.close()
	}
	return targets
}

async function runMode(mode: string, targets: Target[]): Promise<{ entries: any[]; seconds: number }> {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dph-ablation-'))
	const ctx = await chromium.launchPersistentContext(dir, {
		channel: 'msedge',
		headless: false,
		viewport: { width: 1280, height: 800 },
		args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
	})
	try {
		const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
		const p = ctx.pages()[0] ?? (await ctx.newPage())
		await p.goto(`chrome-extension://${new URL(sw.url()).host}/index.html`)
		await p.evaluate(
			async ({ mode, settings }) => {
				await chrome.storage.local.set({ 'dph-analysis-mode': mode, 'dph-ai-settings': settings })
				localStorage.setItem('dph-popup-mode', 'collect')
			},
			{ mode, settings: aiSettings() }
		)
		await p.reload()
		await p.waitForTimeout(3000)
		const queue = p.locator('.panel', { hasText: 'Collection queue' })
		await queue.locator('textarea').fill(targets.map((t) => t.url).join('\n'))
		await queue.getByRole('button', { name: /Add to queue/ }).click()
		await p.waitForTimeout(800)
		await queue.getByRole('button', { name: /Start/ }).click()
		const t0 = Date.now()
		log(mode, 'queue started,', targets.length, 'pages')
		let last = -1
		for (;;) {
			await p.waitForTimeout(15000)
			const entries: any[] = await p.evaluate(
				() =>
					new Promise((r) => {
						const q = indexedDB.open('dph_dataset')
						q.onsuccess = () => {
							try {
								const g = q.result.transaction('dataset_entries').objectStore('dataset_entries').getAll()
								g.onsuccess = () => r(g.result)
							} catch {
								r([])
							}
						}
						q.onerror = () => r([])
					})
			)
			const text = await queue.innerText()
			// "3 done · 1 waiting · 0 failed · 0 skipped": finished when every page has an outcome.
			const n = (word: string) => Number(text.match(new RegExp(`(\\d+) ${word}`))?.[1] ?? 0)
			const failed = n('failed') + n('skipped')
			const finished = n('done') + failed >= targets.length
			if (entries.length !== last) {
				last = entries.length
				log(mode, `${entries.length}/${targets.length} pages saved, ${Math.round((Date.now() - t0) / 60000)} min`)
			}
			if (finished || Date.now() - t0 > 6 * 3600_000) {
				if (failed) log(mode, `${failed} pages failed or skipped`, text.slice(-1500).replace(/\s+/g, ' '))
				return {
					entries: entries.map((e) => ({ url: e.url, timestamp: e.timestamp, labels: (e.auto_labels ?? []).map((l: any) => ({ category: l.category, evidence: l.evidence, confidence: l.confidence })) })),
					seconds: Math.round((Date.now() - t0) / 1000),
				}
			}
		}
	} finally {
		await ctx.close()
		fs.rmSync(dir, { recursive: true, force: true })
	}
}

function score(targets: Target[], entries: any[]) {
	let tp = 0
	let fp = 0
	let fn = 0
	const rows: string[] = []
	for (const t of targets) {
		const e = entries.find((x) => x.url === t.url) ?? entries.find((x) => labPageOf(x.url) === t.page && x.url.includes(t.scenario))
		const predicted = new Set<string>((e?.labels ?? []).map((l: any) => l.category))
		const found: string[] = []
		const missed: string[] = []
		for (const item of t.truth) {
			const ok = [item.category, ...(item.alsoAccept ?? [])].some((c) => predicted.has(c))
			if (ok) found.push(item.category)
			else missed.push(item.category)
		}
		const accepted = new Set(t.truth.flatMap((i) => [i.category, ...(i.alsoAccept ?? [])]))
		const extra = [...predicted].filter((c) => !accepted.has(c))
		tp += found.length
		fn += missed.length
		fp += extra.length
		rows.push(`| ${t.scenario} | ${t.page} | ${e ? 'yes' : 'NOT SAVED'} | ${found.join(', ') || '—'} | ${missed.join(', ') || '—'} | ${extra.join(', ') || '—'} |`)
	}
	const precision = tp + fp ? tp / (tp + fp) : 0
	const recall = tp + fn ? tp / (tp + fn) : 0
	const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
	return { tp, fp, fn, precision, recall, f1, rows }
}

const server = await createLabServer(LAB_PORT)
fs.mkdirSync(OUT, { recursive: true })
try {
	const targets = await findTargets(LAB_PORT)
	log('targets:', targets.map((t) => `${t.scenario}/${t.page}(${t.truth.length})`).join(' '))
	fs.writeFileSync(path.join(OUT, 'targets.json'), JSON.stringify(targets, null, 2))
	const summary: string[] = ['| Mode | Pages | TP | FP | FN | Precision | Recall | F1 | Minutes | Min/page |', '|---|---|---|---|---|---|---|---|---|---|']
	for (const mode of MODES === 'dry' ? [] : MODES.split(',')) {
		const { entries, seconds } = await runMode(mode, targets)
		fs.writeFileSync(path.join(OUT, `${mode}-entries.json`), JSON.stringify(entries, null, 2))
		const s = score(targets, entries)
		const table = ['| Scenario | Page | Saved | Found | Missed | Extra (false positive) |', '|---|---|---|---|---|---|', ...s.rows].join('\n')
		fs.writeFileSync(path.join(OUT, `${mode}-score.md`), `# ${mode}\n\nTP ${s.tp} · FP ${s.fp} · FN ${s.fn} · P ${s.precision.toFixed(2)} · R ${s.recall.toFixed(2)} · F1 ${s.f1.toFixed(2)} · ${Math.round(seconds / 60)} min\n\n${table}\n`)
		summary.push(`| ${mode} | ${entries.length}/${targets.length} | ${s.tp} | ${s.fp} | ${s.fn} | ${s.precision.toFixed(2)} | ${s.recall.toFixed(2)} | ${s.f1.toFixed(2)} | ${Math.round(seconds / 60)} | ${(seconds / 60 / Math.max(1, entries.length)).toFixed(1)} |`)
		fs.writeFileSync(path.join(OUT, 'summary.md'), `${summary.join('\n')}\n`)
		log(mode, 'done:', summary.at(-1))
	}
} finally {
	await server.close()
}
