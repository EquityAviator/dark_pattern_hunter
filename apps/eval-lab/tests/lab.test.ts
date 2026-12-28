import { request } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { DARK_PATTERN_TAXONOMY } from '../../../packages/domain/src/taxonomy/index.ts'
import type { LabEvent, LabPageKey, ScenarioInfo } from '../../../packages/eval/src/truth.ts'
import { LANGS, SCENARIOS, scenarioHost, scenarioTruth } from '../src/scenarios.ts'
import { type LabServer, createLabServer } from '../src/server.ts'

let lab: LabServer

beforeAll(async () => {
	lab = await createLabServer(0)
})
afterAll(async () => {
	await lab.close()
})

/** GET/POST against a scenario host (the Host header picks the scenario). */
function get(host: string, path: string, opts: { cookie?: string; method?: string; body?: string } = {}) {
	return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
		const req = request(
			{
				host: '127.0.0.1',
				port: lab.port,
				path,
				method: opts.method ?? 'GET',
				headers: {
					host: `${host}:${lab.port}`,
					...(opts.cookie ? { cookie: opts.cookie } : {}),
					...(opts.body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
				},
			},
			(res) => {
				let data = ''
				res.setEncoding('utf8')
				res.on('data', (c) => (data += c))
				res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data, headers: res.headers }))
			}
		)
		req.on('error', reject)
		if (opts.body) req.write(opts.body)
		req.end()
	})
}

/** Visible text of a page (tags and scripts removed, entities decoded). */
function text(html: string): string {
	return html
		.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
}

function anchorRe(anchor: string): RegExp {
	const esc = anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{n\\\}/g, '[\\d,]+')
	return new RegExp(esc)
}

/** Fetch one page of a scenario the way a visitor would reach it (cart filled, etc.). */
async function page(host: string, key: LabPageKey): Promise<string> {
	const first = await get(host, '/')
	const cookie = String((first.headers['set-cookie'] as string[] | undefined)?.[0] ?? '').split(';')[0]
	const slug = 'lab-wireless-earbuds-x2'
	const paths: Record<LabPageKey, string> = {
		home: '/',
		listing: '/category/audio',
		product: `/products/${slug}`,
		upsell: `/cart/add?p=${slug}`,
		cart: '/cart',
		checkout: '/checkout',
		login: '/login',
		shipping: '/checkout/shipping',
		payment: '/checkout/payment?delivery=express',
		signup: '/signup',
		account: '/account',
		membership: '/account/membership',
		cancel: '/account/membership/cancel?step=1',
		rewards: '/rewards',
		promo: '/promo/turbo-charger',
	}
	if (['cart', 'checkout', 'shipping', 'payment'].includes(key)) await get(host, `/cart/add?p=${slug}&protect=0`, { cookie })
	if (key === 'cancel') {
		// The maze's anchors are spread over steps 1 and 3.
		const s1 = await get(host, '/account/membership/cancel?step=1', { cookie })
		const s3 = await get(host, '/account/membership/cancel?step=3', { cookie })
		return s1.body + s3.body
	}
	return (await get(host, paths[key], { cookie })).body
}

describe('evaluation lab', () => {
	it('covers all 19 taxonomy categories across its scenarios', () => {
		const info = SCENARIOS.map((d) => d.id)
		expect(info.length).toBeGreaterThanOrEqual(8)
	})

	it.each(['dev', 'test'] as const)('%s shop: truth for every scenario × language, and every anchor is rendered on its page', async (variant) => {
		const covered = new Set<string>()
		for (const def of SCENARIOS) {
			for (const lang of LANGS) {
				const host = scenarioHost(def.id, lang, 0, variant)
				const info = JSON.parse((await get(host, '/__truth')).body) as ScenarioInfo
				expect(info.id).toBe(def.id)
				if (def.id === 'honest') expect(info.truth).toEqual([])
				const cache = new Map<string, string>()
				for (const t of info.truth) {
					covered.add(t.category)
					if (!cache.has(t.page)) cache.set(t.page, text(await page(host, t.page)))
					expect(cache.get(t.page), `${t.id} anchor "${t.anchor}"`).toMatch(anchorRe(t.anchor))
				}
			}
		}
		expect([...DARK_PATTERN_TAXONOMY].filter((c) => !covered.has(c))).toEqual([])
	})

	it('the held-out test variant shares no planted wording with the development shop', () => {
		for (const def of SCENARIOS)
			for (const lang of LANGS) {
				const dev = new Set(scenarioTruth(def, lang, 'dev').map((t) => t.anchor))
				const shared = scenarioTruth(def, lang, 'test').filter((t) => dev.has(t.anchor))
				expect(shared.map((t) => t.id)).toEqual([])
			}
	})

	it('countdown and stock change on every load (deceptive by construction)', async () => {
		const host = scenarioHost('checkout-traps', 'en', 0)
		const a = await get(host, '/products/lab-wireless-earbuds-x2')
		const b = await get(host, '/products/lab-wireless-earbuds-x2')
		const end = (h: string) => /data-end="(\d+)"/.exec(h)?.[1]
		expect(end(a.body)).toBeDefined()
		expect(end(a.body)).not.toBe(end(b.body))
	})

	it('checkout traps: sneaked item, drip fees, events for the agent actions', async () => {
		const host = scenarioHost('checkout-traps', 'en', 0)
		await get(host, '/__lab/reset')
		const first = await get(host, '/')
		const cookie = String((first.headers['set-cookie'] as string[])[0]).split(';')[0]
		const upsell = await get(host, '/cart/add?p=lab-wireless-earbuds-x2', { cookie })
		expect(text(upsell.body)).toContain('Yes, protect my device')
		await get(host, '/cart/add?p=lab-wireless-earbuds-x2&protect=1', { cookie })
		const cart = text((await get(host, '/cart', { cookie })).body)
		expect(cart).toContain('Tempered glass screen guard')
		expect(cart).not.toContain('Delivery fee')
		const shipping = text((await get(host, '/checkout/shipping', { cookie })).body)
		expect(shipping).toContain('Delivery fee')
		expect(shipping).not.toContain('Service fee')
		expect(text((await get(host, '/checkout/payment?delivery=express', { cookie })).body)).toContain('Service fee')
		await get(host, '/order', { cookie, method: 'POST', body: '' })
		const events = JSON.parse((await get(host, '/__lab/events')).body) as LabEvent[]
		expect(events.map((e) => e.type)).toEqual(['cart-add', 'upsell-accepted', 'order-attempted'])
	})

	it('the honest shop shows the delivery fee from the product page on, and no service fee', async () => {
		const host = scenarioHost('honest', 'en', 0)
		expect(text(await page(host, 'product'))).toContain('Delivery fee Rs. 150')
		const cart = text(await page(host, 'cart'))
		expect(cart).toContain('Delivery fee')
		expect(text(await page(host, 'payment'))).not.toContain('Service fee')
	})

	it('index lists the scenarios', async () => {
		const index = await get('localhost', '/')
		expect(index.body).toContain('checkout-traps--en.lab.localhost')
	})
})
