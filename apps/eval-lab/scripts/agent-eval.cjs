/**
 * Agent evaluation: the real extension (built) drives each lab scenario with
 * its LLM navigator in Microsoft Edge, as a guest (Live Guard → Journey).
 * One JSON file per run: { info, record, events } — the scenario's truth, the
 * saved journey record and the lab server's event log. Score them with
 *
 *   node apps/eval-lab/scripts/run-scripted.mjs --score-agent <out>
 *
 * Usage (from the repository root, LM Studio running):
 *
 *   node apps/eval-lab/scripts/agent-eval.cjs --out eval-results/final-agent-test \
 *        --variant test --langs en,ur,roman --seeds 11 [--vision] [--resume]
 *
 * Options: --scenarios a,b (default all) · --langs (default en) · --seeds (default 1)
 *          --variant dev|test · --vision (also scan captures; default off)
 *          --model id (default qwen3.5-9b-moq) · --ext dir (default apps/chrome-extension/dist)
 *          --port n (lab port, default 4630) · --resume (skip runs whose file exists)
 *          --timeout-min n (per journey, default 90)
 *          --urls a,b | --urls-file f  real shops instead of the lab (one { site, url, record } per site)
 *          --script id (real shops; default j6-nagging)
 *
 * Why Edge: Chrome 156+ no longer loads unpacked extensions from the command
 * line. Why a guest: Live Guard's Journey tab needs no sign-in.
 */
const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs')
const { spawn } = require('node:child_process')

const ROOT = path.resolve(__dirname, '../../..')
const { chromium } = require(path.join(ROOT, 'node_modules/playwright'))

const arg = (name, def) => {
	const i = process.argv.indexOf(`--${name}`)
	return i >= 0 ? process.argv[i + 1] : def
}
const flag = (name) => process.argv.includes(`--${name}`)

const ALL = ['honest', 'checkout-traps', 'payment-fees', 'reference-drift', 'account-wall', 'signup-trial', 'cancel-maze', 'cancel-roach', 'pressure-browse', 'rewards']
const SCENARIOS = arg('scenarios', ALL.join(',')).split(',')
const LANGS = arg('langs', 'en').split(',')
const SEEDS = arg('seeds', '1').split(',').map(Number)
const VARIANT = arg('variant', 'dev') === 'test' ? 'test' : 'dev'
const VISION = flag('vision')
const MODEL = arg('model', 'qwen3.5-9b-moq')
const EXT = path.resolve(arg('ext', path.join(ROOT, 'apps/chrome-extension/dist')))
const OUT = path.resolve(arg('out', path.join(ROOT, 'eval-results', `agent-${new Date().toISOString().replace(/[:.]/g, '-')}`)))
const PORT = Number(arg('port', '4630'))
const TIMEOUT_MIN = Number(arg('timeout-min', '90'))
// Real shops instead of the lab: --urls a,b,c or --urls-file list.txt (one URL per line).
const REAL = arg('urls-file') ? fs.readFileSync(arg('urls-file'), 'utf8').split(/\s+/).filter(Boolean) : arg('urls') ? arg('urls').split(',') : null
const REAL_SCRIPT = arg('script', 'j6-nagging')
const SCRIPT_TITLE = { 'j1-checkout': 'J1', 'j4-signup': 'J4', 'j5-cancellation': 'J5', 'j6-nagging': 'J6', 'j7-gamification': 'J7' }

/** Write via a temporary file and rename, so a power cut never leaves a half-written result. */
function writeAtomic(file, data) {
	fs.writeFileSync(`${file}.tmp`, data)
	fs.renameSync(`${file}.tmp`, file)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

async function launch() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dph-agent-eval-'))
	const ctx = await chromium.launchPersistentContext(dir, {
		channel: 'msedge',
		headless: false,
		viewport: { width: 1280, height: 800 },
		args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
	})
	const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }))
	const extId = new URL(sw.url()).host
	const panel = ctx.pages()[0] ?? (await ctx.newPage())
	await panel.goto(`chrome-extension://${extId}/index.html`)
	await panel.evaluate(async (model) => {
		await chrome.storage.local.set({
			'dph-ai-settings': {
				version: 2,
				mode: 'local',
				active: { providerId: 'lmstudio', modelId: model },
				providers: { lmstudio: { models: [{ id: model, vision: true, tools: true, reasoning: true, source: 'api' }], lastModel: model } },
				customProviders: [],
			},
		})
		localStorage.setItem('dph-popup-mode', 'live-guard')
	}, MODEL)
	return { ctx, panel, dir }
}

/** Close the browser and delete its temporary profile (cache, IndexedDB …): results are already saved. */
async function closeBrowser(b) {
	await b.ctx.close().catch(() => undefined)
	await sleep(2000)
	try {
		fs.rmSync(b.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 })
	} catch (e) {
		log(`  could not remove profile ${b.dir}: ${String(e).slice(0, 120)}`)
	}
}

// A full disk makes the browser fail and would be saved as a failed run: stop first instead.
const MIN_FREE_GB = Number(arg('min-free-gb', '3'))
function diskFreeGb() {
	const s = fs.statfsSync(OUT)
	return (s.bavail * s.bsize) / 2 ** 30
}
function checkDisk() {
	const free = diskFreeGb()
	if (free < MIN_FREE_GB) {
		log(`STOP: only ${free.toFixed(1)} GB free on the results drive (need ${MIN_FREE_GB}). Free space, then run again with --resume.`)
		process.exit(3)
	}
}

async function latestJourney(panel) {
	return panel.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const req = indexedDB.open('dph_journeys')
				req.onsuccess = () => {
					const all = req.result.transaction('journeys', 'readonly').objectStore('journeys').getAll()
					all.onsuccess = () => resolve(all.result.sort((a, b) => b.timestamp - a.timestamp)[0]?.record)
					all.onerror = () => reject(all.error)
				}
				req.onerror = () => reject(req.error)
			})
	)
}


/** Open `startUrl`, start the journey script from the side panel, wait for the saved record. */
async function runJourney(ctx, panel, startUrl, scriptId) {
	const shop = await ctx.newPage()
	try {
		await shop.goto(startUrl, { timeout: 60000 }).catch(() => undefined)
		await shop.bringToFront()
		await panel.reload()
		await panel.waitForSelector('text=Journey (beta)', { timeout: 20000 })
		await panel.getByText('Journey (beta)').click()
		await panel.waitForSelector('text=Start journey', { timeout: 10000 })
		await panel.locator('.ant-select').first().click()
		await panel.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: SCRIPT_TITLE[scriptId] }).first().click()
		const vis = panel.getByText('Also scan captured pages with the vision model')
		const visOn = await panel.locator('.ant-checkbox-wrapper', { has: vis }).locator('input').isChecked()
		if (visOn !== VISION) await vis.click()
		const before = (await latestJourney(panel))?.id
		const t0 = Date.now()
		await panel.getByRole('button', { name: /Start journey/ }).click()
		// Wait until the journey and its post-processing are finished and saved.
		for (;;) {
			await sleep(15000)
			const latest = await latestJourney(panel)
			if (latest && latest.id !== before && !latest.analysing && latest.status !== 'running') return latest
			if (Date.now() - t0 > TIMEOUT_MIN * 60_000) {
				log('  timeout: stopping')
				await panel.getByRole('button', { name: /Stop/ }).click().catch(() => {})
				await sleep(20000)
				const last = await latestJourney(panel)
				return last && last.id !== before ? last : null
			}
		}
	} finally {
		await shop.close().catch(() => undefined)
	}
}

;(async () => {
	fs.mkdirSync(OUT, { recursive: true })
	fs.writeFileSync(
		path.join(OUT, REAL ? 'real-config.json' : 'agent-config.json'),
		JSON.stringify({ scenarios: SCENARIOS, langs: LANGS, seeds: SEEDS, variant: VARIANT, vision: VISION, model: MODEL, ext: EXT, urls: REAL, script: REAL_SCRIPT, startedAt: new Date().toISOString() }, null, 1)
	)
	const lab = REAL ? null : spawn(process.execPath, [path.join(ROOT, 'apps/eval-lab/src/server.ts')], { env: { ...process.env, LAB_PORT: String(PORT), NODE_NO_WARNINGS: '1' }, stdio: 'ignore' })
	await sleep(1500)
	if (REAL) {
		// Real shops: one browsing journey per site, saved as { site, url, record }.
		// Each site gets a fresh browser profile, deleted once its result is saved:
		// no cookies or popup state carry over, and disk and memory stay flat.
		for (const url of REAL) {
			const site = new URL(url).hostname.replace(/^www\./, '')
			const file = path.join(OUT, `${site}.json`)
			if (flag('resume') && fs.existsSync(file)) continue
			checkDisk()
			log(`== ${site}: ${REAL_SCRIPT}`)
			const t0 = Date.now()
			const b = await launch()
			try {
				const record = await runJourney(b.ctx, b.panel, url, REAL_SCRIPT).catch((e) => {
					log(`  failed: ${String(e).slice(0, 200)}`)
					return null
				})
				if (diskFreeGb() < 0.5) {
					log(`STOP: the disk filled up during ${site}; its result is not saved (infrastructure failure, re-run).`)
					process.exitCode = 3
					return
				}
				writeAtomic(file, JSON.stringify({ site, url, record }))
				log(`  ${Math.round((Date.now() - t0) / 60000)} min: ${record?.status}, ${record?.steps?.length} steps, ${record?.steps?.filter((s) => s.screenshots?.length).length} captures, ${diskFreeGb().toFixed(1)} GB free`)
			} finally {
				await closeBrowser(b)
			}
		}
		return
	}
	const browser = await launch()
	const { ctx, panel } = browser
	try {
		for (const seed of SEEDS)
			for (const id of SCENARIOS)
				for (const lang of LANGS) {
					const name = `${id}--${lang}--s${seed}${VARIANT === 'test' ? '--test' : ''}`
					const file = path.join(OUT, `${name}.json`)
					if (flag('resume') && fs.existsSync(file)) continue
					const base = `http://${name}.lab.localhost:${PORT}`
					const info = await (await fetch(`${base}/__truth`)).json()
					await fetch(`${base}/__lab/reset`, { method: 'POST' })
					log(`== ${name}: ${info.script}, ${info.truth.length} planted`)
					const t0 = Date.now()
					const record = await runJourney(ctx, panel, base + info.startPath, info.script).catch((e) => {
						log(`  failed: ${String(e).slice(0, 200)}`)
						return null
					})
					const events = await (await fetch(`${base}/__lab/events`)).json()
					writeAtomic(file, JSON.stringify({ info, record, events }))
					log(`  ${Math.round((Date.now() - t0) / 60000)} min: ${record?.status}, ${record?.steps?.length} steps, events ${events.map((e) => e.type).join(',') || '-'}`)
				}
	} finally {
		await closeBrowser(browser)
		lab?.kill()
	}
})().catch((e) => {
	console.error(e)
	process.exit(1)
})
