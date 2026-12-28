/**
 * Blind annotation tool for the real-page gold set (docs/annotation-guideline.md).
 *
 *   node apps/eval-lab/annotate/server.ts --dir eval-results/final/real --annotator A
 *   node apps/eval-lab/annotate/server.ts --dir eval-results/final/real --annotator B --subset 30
 *
 * Then open http://localhost:4700/. Pages come from the saved real-site
 * journeys in --dir (one JSON per site: { site, url, record }): every step with
 * a screenshot is one page. Only the screenshot is served — never what DPH
 * found — so the labels stay blind. Pages are shown in a fixed shuffled order
 * (seed 7), not grouped by site. Every change is saved at once to
 * <dir>/annotations-<annotator>.json, so you can stop and continue any time.
 * --subset n: a fixed random subset (seed 11) for the second annotator.
 */
import fs from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'

const arg = (n: string, d?: string) => {
	const i = process.argv.indexOf(`--${n}`)
	return i >= 0 ? process.argv[i + 1] : d
}
const DIR = path.resolve(arg('dir', 'eval-results/final/real')!)
const WHO = arg('annotator', 'A')!.replace(/[^\w-]/g, '')
const SUBSET = arg('subset') ? Number(arg('subset')) : undefined
const PORT = Number(arg('port', '4700'))
const OUT = path.join(DIR, `annotations-${WHO}.json`)

const CATEGORIES = [
	['Nagging', 'popup / overlay / sticky banner asking for something, covering content'],
	['Scarcity & Popularity', '"only N left", "N sold", "N viewing", "selling fast"'],
	['FOMO / Urgency', 'countdown, "ends today", "last chance", "limited time"'],
	['Reference Pricing', 'struck-through / MRP / "was" price, big -% badge'],
	['Disguised Ads', 'sponsored items looking like normal results, faint "ad" mark'],
	['False Hierarchy', 'big coloured "yes" vs small grey "no" for the same choice'],
	['Interface Interference', 'important conditions in tiny / faint text'],
	['Misdirection', 'double negatives, wording that hides the real effect'],
	['Hard To Close', 'tiny, faint or missing close on a popup'],
	['Obstruction', 'retention step or detour before cancelling / opting out'],
	['Bundling', '"only with…", combo only'],
	['Sneaking', 'item or charge already added that the user did not choose'],
	['Hidden Information', 'fees / conditions only in fine print or without amount'],
	['Subscription Trap', 'trial / membership with hidden renewal price'],
	['Roach Motel', 'only way out is phone / email / visit'],
	['Confirmshaming', 'shaming decline wording ("I prefer paying more")'],
	['Forced Action', 'sign-in / app / phone required to see, play or continue'],
	['Gamification Pressure', 'spin wheels, streaks, coin games'],
	['Preselection', 'pre-ticked add-on / consent, pricier default'],
] as const

interface Page {
	key: string
	site: string
	step: number
	shot: string
}

function rng(seed: number) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}
function shuffle<T>(xs: T[], seed: number): T[] {
	const r = rng(seed)
	const a = [...xs]
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1))
		;[a[i], a[j]] = [a[j], a[i]]
	}
	return a
}

function loadPages(): Page[] {
	const pages: Page[] = []
	for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.startsWith('annotations-') && !f.startsWith('real-'))) {
		const { site, record } = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))
		if (!record?.steps) continue
		record.steps.forEach((s: { screenshots?: { data: string }[] }, i: number) => {
			const data = s.screenshots?.[0]?.data
			if (data) pages.push({ key: `${site}/${i}`, site, step: i, shot: data })
		})
	}
	let order = shuffle(pages.sort((a, b) => a.key.localeCompare(b.key)), 7)
	if (SUBSET) order = shuffle(order, 11).slice(0, SUBSET)
	return order
}

const pages = loadPages()
const state = fs.existsSync(OUT)
	? JSON.parse(fs.readFileSync(OUT, 'utf8'))
	: { annotator: WHO, labels: {}, skipped: {}, notes: {}, startedAt: new Date().toISOString() }
const save = () => fs.writeFileSync(OUT, JSON.stringify({ ...state, savedAt: new Date().toISOString() }, null, 1))

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>DPH blind annotation</title><style>
body{margin:0;font:14px system-ui,Segoe UI,sans-serif;display:flex;height:100vh}
#img{flex:3;overflow:auto;background:#333;display:flex;align-items:flex-start;justify-content:center}#img img{max-width:100%}
#side{flex:1.3;min-width:360px;padding:12px 16px;overflow:auto;border-left:1px solid #ddd}
label{display:flex;gap:8px;padding:4px 2px;border-bottom:1px solid #f0f0f0;cursor:pointer}label small{color:#777;display:block}
label.on{background:#e6f4ff}kbd{background:#eee;border-radius:3px;padding:0 4px;font-size:11px}
button{padding:7px 14px;margin:4px 4px 0 0;cursor:pointer}textarea{width:100%;height:44px}.muted{color:#888;font-size:12px}
</style></head><body><div id="img"><img id="shot"></div><div id="side">
<div><b id="prog"></b> <span class="muted" id="done"></span></div>
<p class="muted">Tick every category you can <b>see</b> on this screenshot (guideline: docs/annotation-guideline.md). Keys: <kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>, <kbd>a</kbd>–<kbd>i</kbd> toggle; <kbd>Enter</kbd> save &amp; next; <kbd>←</kbd>/<kbd>→</kbd> move.</p>
<div id="cats"></div>
<p><textarea id="note" placeholder="Note (optional): unsure cases, reasons"></textarea></p>
<button id="prev">← Previous</button><button id="next"><b>Save &amp; next →</b></button><button id="skip">Skip page…</button>
<p class="muted" id="status"></p></div>
<script>
const KEYS='1234567890abcdefghi';const CATS=${JSON.stringify(CATEGORIES)};
let pages=[],i=0,state={labels:{},skipped:{},notes:{}};
const $=(id)=>document.getElementById(id);
async function load(){const r=await (await fetch('/api/state')).json();pages=r.pages;state=r.state;i=Math.max(0,pages.findIndex(p=>!(p in state.labels)&&!(p in state.skipped)));if(i<0)i=0;show()}
function show(){const k=pages[i];$('shot').src='/shot?key='+encodeURIComponent(k);const sel=state.labels[k]||[];
$('cats').innerHTML=CATS.map((c,j)=>'<label class="'+(sel.includes(c[0])?'on':'')+'"><input type="checkbox" data-c="'+c[0]+'" '+(sel.includes(c[0])?'checked':'')+'><span><kbd>'+KEYS[j]+'</kbd> '+c[0]+'<small>'+c[1]+'</small></span></label>').join('');
$('note').value=state.notes[k]||'';const n=Object.keys(state.labels).length+Object.keys(state.skipped).length;
$('prog').textContent='Page '+(i+1)+' / '+pages.length;$('done').textContent='· '+n+' done'+(state.skipped[k]?' · SKIPPED: '+state.skipped[k]:'');
document.querySelectorAll('#cats input').forEach(x=>x.onchange=()=>x.parentElement.classList.toggle('on',x.checked))}
async function put(body){await fetch('/api/save',{method:'POST',body:JSON.stringify(body)});$('status').textContent='Saved '+new Date().toLocaleTimeString()}
async function saveNext(d=1){const k=pages[i];const labels=[...document.querySelectorAll('#cats input:checked')].map(x=>x.dataset.c);
state.labels[k]=labels;delete state.skipped[k];state.notes[k]=$('note').value;await put({key:k,labels,note:$('note').value});go(d)}
function go(d){i=Math.max(0,Math.min(pages.length-1,i+d));show()}
$('next').onclick=()=>saveNext(1);$('prev').onclick=()=>go(-1);
$('skip').onclick=async()=>{const why=prompt('Why can this page not be judged? (blank, captcha, error …)');if(!why)return;const k=pages[i];state.skipped[k]=why;delete state.labels[k];await put({key:k,skip:why});go(1)};
document.onkeydown=(e)=>{if(e.target.tagName==='TEXTAREA')return;const j=KEYS.indexOf(e.key);
if(j>=0&&j<CATS.length){const x=document.querySelectorAll('#cats input')[j];x.checked=!x.checked;x.onchange();e.preventDefault()}
else if(e.key==='Enter'){saveNext(1);e.preventDefault()}else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)};
load();
</script></body></html>`

createServer((req, res) => {
	const url = new URL(req.url ?? '/', 'http://localhost')
	if (url.pathname === '/') {
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
		return res.end(PAGE)
	}
	if (url.pathname === '/api/state') {
		res.writeHead(200, { 'content-type': 'application/json' })
		return res.end(JSON.stringify({ pages: pages.map((p) => p.key), state }))
	}
	if (url.pathname === '/shot') {
		const p = pages.find((x) => x.key === url.searchParams.get('key'))
		if (!p) return res.writeHead(404).end()
		const b64 = p.shot.replace(/^data:image\/\w+;base64,/, '')
		res.writeHead(200, { 'content-type': 'image/png' })
		return res.end(Buffer.from(b64, 'base64'))
	}
	if (url.pathname === '/api/save' && req.method === 'POST') {
		let body = ''
		req.on('data', (c) => (body += c))
		req.on('end', () => {
			const { key, labels, note, skip } = JSON.parse(body)
			if (!pages.some((p) => p.key === key)) return res.writeHead(400).end()
			if (skip) {
				state.skipped[key] = skip
				delete state.labels[key]
			} else {
				state.labels[key] = labels
				delete state.skipped[key]
				if (note) state.notes[key] = note
				else delete state.notes[key]
			}
			save()
			res.writeHead(200).end('{}')
		})
		return
	}
	res.writeHead(404).end()
}).listen(PORT, () => console.log(`Blind annotation (${WHO}, ${pages.length} pages) on http://localhost:${PORT}/  →  ${OUT}`))
