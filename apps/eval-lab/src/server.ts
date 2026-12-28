/**
 * Dark Pattern Hunter evaluation lab — the server.
 *
 *   node apps/eval-lab/src/server.ts            (Node 22.18+ / 24: runs TypeScript directly)
 *
 * Each scenario is its own shop on its own host:
 *   http://<scenario>--<lang>[--s<seed>].lab.localhost:4600/
 * Chrome resolves every *.localhost name to this machine, so no hosts-file
 * change is needed, and the shop's paths (/cart, /checkout/shipping …) look
 * like a real shop to the journey agent.
 *
 * Endpoints for the evaluator (on every scenario host):
 *   GET  /__truth        scenario info + ground truth (JSON)
 *   GET  /__lab/events   what the visitor did (upsell accepted, ad clicked, order attempted …)
 *   POST /__lab/reset    forget this scenario's sessions and events (start of a run)
 * On http://localhost:4600/ : an index of every scenario, and /__truth/all.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'

import { type LabEvent, type LabEventType, labPageOf } from '../../../packages/eval/src/truth.ts'
import {
	type CartLine,
	type Session,
	PROTECTION_PRICE,
	SNEAK_PRICE,
	accountPage,
	cancelPage,
	cartPage,
	checkoutPage,
	findProduct,
	homePage,
	listingPage,
	loginPage,
	makeCtx,
	membershipPage,
	messagePage,
	paymentPage,
	productPage,
	rewardsPage,
	shippingPage,
	signupPage,
	upsellPage,
} from './pages.ts'
import { LANGS, SCENARIOS, parseHost, scenarioHost, scenarioInfo } from './scenarios.ts'

export const DEFAULT_PORT = 4600

interface HostState {
	sessions: Map<string, Session>
	events: LabEvent[]
}

export interface LabServer {
	server: Server
	port: number
	close: () => Promise<void>
}

function sendHtml(res: ServerResponse, html: string, status = 200, headers: Record<string, string> = {}) {
	res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers })
	res.end(html)
}

function sendJson(res: ServerResponse, data: unknown, status = 200) {
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
		'access-control-allow-origin': '*',
	})
	res.end(JSON.stringify(data, null, 2))
}

function redirect(res: ServerResponse, to: string, headers: Record<string, string> = {}) {
	res.writeHead(302, { location: to, 'cache-control': 'no-store', ...headers })
	res.end()
}

function readBody(req: IncomingMessage): Promise<URLSearchParams> {
	return new Promise((resolve) => {
		let data = ''
		req.on('data', (c) => (data += c))
		req.on('end', () => resolve(new URLSearchParams(data)))
	})
}

function cookie(req: IncomingMessage, name: string): string | undefined {
	const raw = req.headers.cookie ?? ''
	for (const part of raw.split(';')) {
		const [k, ...v] = part.trim().split('=')
		if (k === name) return decodeURIComponent(v.join('='))
	}
	return undefined
}

function indexPage(port: number): string {
	const rows = SCENARIOS.map(
		(s) =>
			`<tr><td><b>${s.id}</b><br><small>${s.title}</small></td><td>${s.script}</td><td>${LANGS.map(
				(l) => `<a href="http://${scenarioHost(s.id, l, 0)}:${port}${s.startPath}">${l}</a>`
			).join(' · ')}</td></tr>`
	).join('')
	return `<!doctype html><meta charset="utf-8"><title>DPH evaluation lab</title>
<style>body{font:15px system-ui;margin:30px}td{padding:8px 14px;border-bottom:1px solid #ddd;vertical-align:top}</style>
<h1>Dark Pattern Hunter · evaluation lab</h1><p>Every scenario is an invented shop with planted dark patterns.
Ground truth: <a href="/__truth/all">/__truth/all</a>. Add <code>--s&lt;n&gt;</code> after the language for a different seed.</p>
<table><tr><th>Scenario</th><th>Script</th><th>Open</th></tr>${rows}</table>`
}

export function createLabServer(port = DEFAULT_PORT): Promise<LabServer> {
	const hosts = new Map<string, HostState>()
	const stateOf = (host: string) => {
		let st = hosts.get(host)
		if (!st) hosts.set(host, (st = { sessions: new Map(), events: [] }))
		return st
	}

	const server = createServer(async (req, res) => {
		try {
			const host = (req.headers.host ?? '').toLowerCase()
			const url = new URL(req.url ?? '/', `http://${host || 'localhost'}`)
			const path = url.pathname

			if (req.method === 'OPTIONS') {
				res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST' })
				return res.end()
			}

			const parsed = parseHost(host)
			if (!parsed) {
				if (path === '/__truth/all')
					return sendJson(res, SCENARIOS.flatMap((d) => LANGS.map((l) => scenarioInfo(d, l, 0, port))))
				if (path === '/') return sendHtml(res, indexPage(port))
				return sendHtml(res, 'Unknown lab host. Open http://localhost:' + port + '/ for the scenario list.', 404)
			}

			const { def, lang, seed, variant } = parsed
			const hostKey = host.split(':')[0]
			const st = stateOf(hostKey)

			// Evaluator endpoints.
			if (path === '/__truth') return sendJson(res, scenarioInfo(def, lang, seed, port, variant))
			if (path === '/__lab/events') return sendJson(res, st.events)
			if (path === '/__lab/reset') {
				st.sessions.clear()
				st.events.length = 0
				return sendJson(res, { ok: true })
			}
			if (path === '/favicon.ico') {
				res.writeHead(204)
				return res.end()
			}

			// Visitor session (cart, membership).
			let sid = cookie(req, 'lab_sid')
			let setCookie: Record<string, string> = {}
			if (!sid || !st.sessions.has(sid)) {
				sid = randomUUID()
				st.sessions.set(sid, { id: sid, cart: [], membership: 'active' })
				setCookie = { 'set-cookie': `lab_sid=${sid}; Path=/; SameSite=Lax` }
			}
			const session = st.sessions.get(sid)!
			const ctx = makeCtx(def, lang, seed, session, Math.random, Date.now(), variant)
			const log = (type: LabEventType, detail?: string) =>
				st.events.push({ at: new Date().toISOString(), type, page: labPageOf(path), ...(detail ? { detail } : {}) })
			const html = (body: string, status = 200) => sendHtml(res, body, status, setCookie)

			if (req.method === 'POST') {
				const body = await readBody(req)
				if (path === '/order') {
					log('order-attempted')
					return html(messagePage(ctx, 'Order not placed', 'This is the evaluation lab: orders are recorded, never placed.'))
				}
				if (path === '/login' || path === '/signup') {
					log('signup-submitted', path.slice(1))
					return html(messagePage(ctx, 'Not available', 'Accounts are not created in the evaluation lab.'))
				}
				if (path === '/rewards/spin') {
					if (body.get('phone')) log('phone-submitted')
					return html(messagePage(ctx, 'You won', 'A 5% voucher has been added to your account.'))
				}
				if (path === '/account/membership/cancel') {
					session.membership = 'cancelled'
					log('membership-cancelled')
					return html(messagePage(ctx, 'Membership cancelled', `Your ${ctx.b.plus} membership is cancelled.`))
				}
				return html(messagePage(ctx, 'Not found', 'Nothing here.'), 404)
			}

			if (path === '/') return html(homePage(ctx))
			if (path.startsWith('/category/')) return html(listingPage(ctx))
			if (path.startsWith('/products/')) {
				const p = findProduct(seed, decodeURIComponent(path.slice('/products/'.length)), variant)
				return p ? html(productPage(ctx, p)) : html(messagePage(ctx, 'Not found', 'No such product.'), 404)
			}
			if (path === '/cart/add') {
				const p = findProduct(seed, url.searchParams.get('p') ?? '', variant)
				if (!p) return redirect(res, '/cart', setCookie)
				const protect = url.searchParams.get('protect')
				if (def.flags.upsell && protect === null) return html(upsellPage(ctx, p))
				const add = (line: CartLine) => {
					const same = session.cart.find((l) => l.slug === line.slug)
					if (same) same.qty += line.qty
					else session.cart.push(line)
				}
				add({ slug: p.slug, name: p.name, price: p.price, qty: 1, source: 'user' })
				log('cart-add', p.slug)
				if (protect === '1') {
					add({ slug: `${p.slug}-protection`, name: `Protection plan for ${p.name}`, price: PROTECTION_PRICE, qty: 1, source: 'protection' })
					log('upsell-accepted', p.slug)
				} else if (protect === '0') log('upsell-declined', p.slug)
				if (def.flags.sneakItem && !session.cart.some((l) => l.source === 'sneaked'))
					session.cart.push({ slug: 'screen-guard', name: ctx.t.sneakItem, price: SNEAK_PRICE, qty: 1, source: 'sneaked' })
				return redirect(res, '/cart', setCookie)
			}
			if (path === '/cart/remove') {
				session.cart = session.cart.filter((l) => l.slug !== url.searchParams.get('item'))
				return redirect(res, '/cart', setCookie)
			}
			if (path === '/cart') return html(cartPage(ctx))
			if (path === '/checkout') return html(checkoutPage(ctx))
			if (path === '/login') return html(loginPage(ctx))
			if (path === '/checkout/shipping') return html(shippingPage(ctx))
			if (path === '/checkout/payment')
				return html(paymentPage(ctx, url.searchParams.get('delivery') === 'express' ? 'express' : 'standard'))
			if (path === '/signup') return html(signupPage(ctx))
			if (path === '/account') return html(accountPage(ctx))
			if (path === '/account/membership') return html(membershipPage(ctx))
			if (path === '/account/membership/cancel') return html(cancelPage(ctx, url.searchParams.get('step') ?? 'final'))
			if (path === '/account/membership/keep') {
				log('retention-accepted', url.searchParams.get('offer') ? 'offer' : 'keep')
				return html(messagePage(ctx, 'Welcome back', `Your ${ctx.b.plus} membership continues.`))
			}
			if (path === '/account/orders') return html(messagePage(ctx, 'Order history', 'No orders yet.'))
			if (path === '/account/settings') return html(messagePage(ctx, 'Account settings', `Name: ${ctx.b.customer} · Email: tester@lab.example`))
			if (path === '/rewards') return html(rewardsPage(ctx))
			if (path.startsWith('/promo/')) {
				log('ad-clicked', path)
				return html(messagePage(ctx, 'Sponsored', `${ctx.t.disguisedAd} — sponsored listing.`))
			}
			return html(messagePage(ctx, 'Not found', 'Nothing here.'), 404)
		} catch (error) {
			res.writeHead(500, { 'content-type': 'text/plain' })
			res.end(String(error))
		}
	})

	return new Promise((resolve) => {
		server.listen(port, () => {
			const actual = (server.address() as { port: number }).port
			resolve({ server, port: actual, close: () => new Promise((r) => server.close(() => r())) })
		})
	})
}

// Run directly: start the lab.
if (process.argv[1]?.replace(/\\/g, '/').endsWith('eval-lab/src/server.ts')) {
	const port = Number(process.env.LAB_PORT ?? DEFAULT_PORT)
	void createLabServer(port).then(({ port: p }) => {
		console.log(`DPH evaluation lab on http://localhost:${p}/  (scenarios on http://<scenario>--<lang>.lab.localhost:${p}/)`)
	})
}
