// Local relay for a rate-limited OpenAI-compatible API, used by model-comparison.sh.
// Spaces requests, retries 429/5xx, adds the API key (so the browser under test
// never holds it) and logs one JSON line per call: model, status, latency, tokens.
//   node api-pacer.mjs <base-url> <key-file> <log.jsonl> [port=4711] [requests-per-minute=9]
import fs from 'node:fs'
import http from 'node:http'

const [BASE, KEY_FILE, LOG, PORT = '4711', RPM = '9'] = process.argv.slice(2)
const key = fs.readFileSync(KEY_FILE, 'utf8').trim()
const gap = 60_000 / Number(RPM)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
let nextSlot = 0
async function slot() {
	const at = Math.max(Date.now(), nextSlot)
	nextSlot = at + gap
	await sleep(at - Date.now())
}

http
	.createServer(async (req, res) => {
		if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()
		const chunks = []
		for await (const c of req) chunks.push(c)
		const body = Buffer.concat(chunks)
		let model = ''
		try {
			model = JSON.parse(body.toString()).model
		} catch {}
		let status = 0
		let text = ''
		let ms = 0
		let attempt = 0
		for (attempt = 1; attempt <= 6; attempt++) {
			await slot()
			const t0 = Date.now()
			try {
				const r = await fetch(BASE + req.url.replace(/^\/v1/, ''), {
					method: req.method,
					headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
					body: req.method === 'POST' ? body : undefined,
					signal: AbortSignal.timeout(240_000),
				})
				status = r.status
				text = await r.text()
				ms = Date.now() - t0
				if (status !== 429 && status < 500) break
				await sleep(Number(r.headers.get('retry-after') ?? 5) * 1000)
			} catch (e) {
				status = 504
				ms = Date.now() - t0
				text = JSON.stringify({ error: { message: String(e) } })
			}
		}
		let usage
		let finish
		try {
			const j = JSON.parse(text)
			usage = j.usage && { in: j.usage.prompt_tokens, out: j.usage.completion_tokens }
			finish = j.choices?.[0]?.finish_reason
		} catch {}
		fs.appendFileSync(LOG, `${JSON.stringify({ t: new Date().toISOString(), model, status, ms, attempt, finish, usage, error: status >= 400 ? text.slice(0, 300) : undefined })}\n`)
		res.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(text)
	})
	.listen(Number(PORT), '127.0.0.1', () => console.log(`relay on http://127.0.0.1:${PORT}/v1, ${RPM} requests/minute`))
