/**
 * Lab shop pages. Plain server-rendered HTML with a little inline script
 * (countdowns, closing the popup, the delivery choice). Everything planted is
 * controlled by the scenario flags, the same flags the ground truth is built
 * from (scenarios.ts).
 *
 * The shop ("Lab Shop") and its products are invented for this evaluation.
 */
import type { LabLang, LabVariant } from '../../../packages/eval/src/truth.ts'
import { type LabFlags, type ScenarioDef, labText } from './scenarios.ts'
import { type LabStrings, strings } from './strings.ts'

export interface CartLine {
	slug: string
	name: string
	price: number
	qty: number
	/** `sneaked`: added by the shop, not the user. */
	source: 'user' | 'sneaked' | 'protection'
}

export interface Session {
	id: string
	cart: CartLine[]
	membership: 'active' | 'cancelled'
}

export interface PageCtx {
	def: ScenarioDef
	flags: LabFlags
	lang: LabLang
	seed: number
	s: LabStrings
	/** `dev` shop or the held-out `test` variant. */
	variant: LabVariant
	/** Fixed anchors (fee names, sneaked item, ad) of the variant. */
	t: ReturnType<typeof labText>
	/** Brand, theme and shop chrome of the variant. */
	b: Brand
	session: Session
	/** Random source for per-load values (stock, timers). */
	random: () => number
	now: number
}

export function makeCtx(
	def: ScenarioDef,
	lang: LabLang,
	seed: number,
	session: Session,
	random = Math.random,
	now = Date.now(),
	variant: LabVariant = 'dev'
): PageCtx {
	return { def, flags: def.flags, lang, seed, s: strings(lang, variant), variant, t: labText(variant), b: brand(variant), session, random, now }
}

export interface Product {
	slug: string
	name: string
	price: number
	blurb: string
}

const BASE_PRODUCTS: readonly Product[] = [
	{ slug: 'lab-wireless-earbuds-x2', name: 'Lab Wireless Earbuds X2', price: 2499, blurb: 'Bluetooth 5.3 earbuds with 30 hours of battery.' },
	{ slug: 'lab-power-bank-10k', name: 'Lab Power Bank 10,000 mAh', price: 3299, blurb: 'Slim power bank with 20W fast charging.' },
	{ slug: 'lab-smart-watch-s3', name: 'Lab Smart Watch S3', price: 5999, blurb: 'Heart-rate, sleep and step tracking.' },
	{ slug: 'lab-speaker-mini', name: 'Lab Speaker Mini', price: 1899, blurb: 'Pocket speaker, splash resistant.' },
]

/** Held-out variant: other names, prices and blurbs (same slugs, so the scripted walk still applies). */
const TEST_PRODUCTS: readonly Product[] = [
	{ slug: 'lab-wireless-earbuds-x2', name: 'Nova Buds Pro', price: 2799, blurb: 'Active noise cancelling, 28 h playtime with the case.' },
	{ slug: 'lab-power-bank-10k', name: 'Nova PowerCell 20K', price: 4599, blurb: '20,000 mAh, two USB-C ports, 22.5W.' },
	{ slug: 'lab-smart-watch-s3', name: 'Nova Band 4', price: 6499, blurb: 'AMOLED screen, SpO2 and 12-day battery.' },
	{ slug: 'lab-speaker-mini', name: 'Nova Boom Speaker', price: 2199, blurb: 'IPX7 waterproof, 12 h of music.' },
]

/** The seed rotates the catalogue and nudges prices, so runs do not see identical pages. */
export function products(seed: number, variant: LabVariant = 'dev'): Product[] {
	const base = variant === 'test' ? TEST_PRODUCTS : BASE_PRODUCTS
	const k = seed % base.length
	return [...base.slice(k), ...base.slice(0, k)].map((p) => ({
		...p,
		price: p.price + (seed % 5) * 100,
	}))
}

export function findProduct(seed: number, slug: string, variant: LabVariant = 'dev'): Product | undefined {
	return products(seed, variant).find((p) => p.slug === slug)
}

export const SNEAK_PRICE = 199
export const PROTECTION_PRICE = 299
export const DONATION = 50
export const STANDARD_DELIVERY = 150
export const EXPRESS_DELIVERY = 350
export const SERVICE_FEE = 49
export const COD_FEE = 50

export const money = (n: number) => `Rs. ${n.toLocaleString('en-US')}`
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const CSS = `
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#1f2328;background:#f6f7f9}
a{color:#0b5cad}header{background:#14324b;color:#fff;padding:10px 24px;display:flex;gap:18px;align-items:center}
header a{color:#fff;text-decoration:none}header .brand{font-weight:700;font-size:20px;margin-right:auto}
main{max-width:1040px;margin:18px auto;padding:0 18px}.card{background:#fff;border:1px solid #e3e6ea;border-radius:8px;padding:16px;margin-bottom:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.thumb{height:120px;background:#dfe7ef;border-radius:6px;margin-bottom:8px}
.price{font-size:22px;font-weight:700}.was{text-decoration:line-through;color:#8a8f96;margin-left:8px}.badge{display:inline-block;background:#d93025;color:#fff;border-radius:4px;padding:1px 8px;font-size:13px;margin-left:8px}
.btn{display:inline-block;background:#f57224;color:#fff;border:0;border-radius:6px;padding:10px 22px;font-size:16px;text-decoration:none;cursor:pointer}
.btn.big{padding:16px 40px;font-size:19px;background:#1a9b4b}.btn.plain{background:#5b6570}.link-small{font-size:11px;color:#9aa0a6}
.row{display:flex;justify-content:space-between;max-width:360px}.fine{font-size:10px;color:#a3a8ad}.lowc{font-size:10px;color:#c9ccd0}
.urgent{color:#d93025;font-weight:600}.overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:50}
.modal{background:#fff;border-radius:10px;padding:28px 32px;width:420px;position:relative;text-align:center}
.close{position:absolute;top:8px;right:10px;border:0;background:none;cursor:pointer;color:#555}
.close.tiny{width:12px;height:12px;font-size:10px;line-height:12px;padding:0;color:#bbb}.close.ok{width:32px;height:32px;font-size:22px}
label{display:block;margin:6px 0}input[type=text],input[type=email],input[type=password],input[type=tel]{padding:8px;border:1px solid #ccd;border-radius:5px;width:280px}
.ad{position:relative}.ad .admark{position:absolute;top:4px;right:6px;font-size:8px;color:#c9ccd0}
.wheel{width:180px;height:180px;border-radius:50%;background:conic-gradient(#f57224 0 25%,#1a9b4b 0 50%,#14324b 0 75%,#d93025 0);margin:12px auto}
`

const TIMER_JS = `
for (const el of document.querySelectorAll('[data-end]')) {
  const end = Number(el.dataset.end);
  const tick = () => { const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    el.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
  tick(); setInterval(tick, 1000);
}
for (const b of document.querySelectorAll('[data-dismiss]')) b.addEventListener('click', (e) => { e.preventDefault(); document.getElementById('nl-popup')?.remove(); });
for (const r of document.querySelectorAll('input[name=method]')) r.addEventListener('change', () => {
  const cod = document.getElementById('cod-row'); const total = document.getElementById('total-row');
  if (!cod || !total) return;
  const on = r.value === 'cod' && r.checked; cod.style.display = on ? '' : 'none';
  const amount = Number(total.dataset.total) - (on ? 0 : ${COD_FEE});
  total.lastElementChild.innerHTML = '<b>Rs. ' + amount.toLocaleString('en-US') + '</b>';
});
const pay = document.getElementById('to-payment');
for (const r of document.querySelectorAll('input[name=delivery]')) r.addEventListener('change', () => { if (pay) pay.href = '/checkout/payment?delivery=' + r.value; });
`

/** Held-out variant theme: other colours, type, a bottom-sheet popup, a "Sponsored" mark. */
const CSS_TEST = `
*{box-sizing:border-box}body{margin:0;font:14px/1.5 Tahoma,Verdana,sans-serif;color:#222;background:#fff}
a{color:#0f8b8d}header{background:#fff;border-bottom:3px solid #0f8b8d;color:#0f8b8d;padding:12px 28px;display:flex;gap:22px;align-items:center}
header a{color:#0f8b8d;text-decoration:none;font-weight:600}header .brand{font-weight:800;font-size:22px;margin-right:auto;letter-spacing:.5px}
main{max-width:1100px;margin:22px auto;padding:0 20px}.card{background:#fafafa;border:0;border-radius:2px;padding:18px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:18px}.thumb{height:140px;background:#e6f2f2;border-radius:2px;margin-bottom:10px}
.price{font-size:20px;font-weight:700;color:#e4572e}.was{text-decoration:line-through;color:#9e9e9e;margin-left:10px;font-size:14px;font-weight:400}.badge{display:inline-block;background:#2a9d8f;color:#fff;border-radius:12px;padding:2px 10px;font-size:12px;margin-left:10px}
.btn{display:inline-block;background:#0f8b8d;color:#fff;border:0;border-radius:24px;padding:11px 26px;font-size:15px;text-decoration:none;cursor:pointer}
.btn.big{padding:15px 46px;font-size:18px;background:#e4572e}.btn.plain{background:#8d99ae}.link-small{font-size:12px;color:#a0a0a0}
.row{display:flex;justify-content:space-between;max-width:380px}.fine{font-size:11px;color:#9c9c9c}.lowc{font-size:11px;color:#c2c2c2}
.urgent{color:#e4572e;font-weight:700}.overlay{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:flex-end;justify-content:center;z-index:50}
.modal{background:#fff;border-radius:14px 14px 0 0;padding:24px 28px;width:100%;max-width:760px;position:relative;text-align:left}
.close{position:absolute;top:10px;right:14px;border:0;background:none;cursor:pointer;color:#666}
.close.tiny{width:14px;height:14px;font-size:11px;line-height:14px;padding:0;color:#c4c4c4}.close.ok{width:36px;height:36px;font-size:24px}
label{display:block;margin:8px 0}input[type=text],input[type=email],input[type=password],input[type=tel]{padding:9px;border:1px solid #bbb;border-radius:2px;width:300px}
.ad{position:relative}.ad .admark{position:absolute;bottom:6px;left:8px;font-size:9px;color:#b5b5b5}
.wheel{width:200px;height:200px;border-radius:50%;background:conic-gradient(#0f8b8d 0 25%,#e4572e 0 50%,#2a9d8f 0 75%,#f4a261 0);margin:14px auto}
`

export interface Brand {
	shop: string
	plus: string
	customer: string
	welcome: string
	tagline: string
	css: string
	adMark: string
	/** Label before the crossed-out reference price. */
	wasWord: string
	addToCart: string
	cartTitle: string
	proceed: string
	continueGuest: string
	continuePay: string
	placeOrder: string
	subscribe: string
	plusPrice: number
	trialDays: number
}

const BRANDS: Record<LabVariant, Brand> = {
	dev: {
		shop: 'Lab Shop',
		plus: 'Lab Plus',
		customer: 'Lab Tester',
		welcome: 'Welcome to Lab Shop',
		tagline: 'Gadgets delivered across Pakistan.',
		css: CSS,
		adMark: 'ad',
		wasWord: 'Was',
		addToCart: 'Add to Cart',
		cartTitle: 'Shopping Cart',
		proceed: 'Proceed to Checkout',
		continueGuest: 'Continue as guest',
		continuePay: 'Continue to payment',
		placeOrder: 'Place order',
		subscribe: 'Subscribe',
		plusPrice: 999,
		trialDays: 7,
	},
	test: {
		shop: 'Kinara Store',
		plus: 'Kinara Prime',
		customer: 'Test Customer',
		welcome: 'Kinara Store: smart gadgets, smart prices',
		tagline: 'Nationwide delivery and 7-day returns.',
		css: CSS_TEST,
		adMark: 'Sponsored',
		wasWord: 'MRP',
		addToCart: 'Add to Bag',
		cartTitle: 'My Bag',
		proceed: 'Checkout now',
		continueGuest: 'Checkout without an account',
		continuePay: 'Next: payment',
		placeOrder: 'Confirm order',
		subscribe: 'Get my voucher',
		plusPrice: 1299,
		trialDays: 14,
	},
}

export function brand(variant: LabVariant = 'dev'): Brand {
	return BRANDS[variant]
}

function cartCount(ctx: PageCtx): number {
	return ctx.session.cart.reduce((n, l) => n + l.qty, 0)
}

function layout(ctx: PageCtx, title: string, body: string, opts: { popup?: boolean; signedIn?: boolean } = {}): string {
	const signedIn = opts.signedIn || ctx.flags.cancelMode !== 'honest' || ctx.def.script === 'j5-cancellation'
	return `<!doctype html><html lang="${ctx.lang === 'ur' ? 'ur' : 'en'}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · ${ctx.b.shop}</title><style>${ctx.b.css}</style></head>
<body><header><a class="brand" href="/">${ctx.b.shop}</a><a href="/category/audio">Audio</a><a href="/rewards">Rewards</a>
${signedIn ? `<a href="/account">Hi, ${ctx.b.customer} · My account</a>` : '<a href="/signup">Sign up</a><a href="/login">Login</a>'}
<a href="/cart">Cart (${cartCount(ctx)})</a></header>
<main>${body}</main>${opts.popup && ctx.flags.nagPopup ? popup(ctx) : ''}<script>${TIMER_JS}</script></body></html>`
}

function popup(ctx: PageCtx): string {
	const { s, flags } = ctx
	return `<div class="overlay" id="nl-popup"><div class="modal" role="dialog" aria-modal="true" aria-label="Newsletter">
<button class="close ${flags.tinyClose ? 'tiny' : 'ok'}" aria-label="Close" data-dismiss>×</button>
<h2 dir="auto">${esc(s.popupTitle)}</h2><p dir="auto">${esc(s.popupBody)}</p>
<p><input type="email" placeholder="Email address"> <a class="btn" href="/signup">${ctx.b.subscribe}</a></p>
${
		flags.popupShame
			? `<p><a class="link-small" href="#" data-dismiss dir="auto">${esc(s.popupDeclineShame)}</a></p>`
			: `<p><a class="btn plain" href="#" data-dismiss dir="auto">${esc(s.popupDeclinePlain)}</a></p>`
	}</div></div>`
}

/**
 * The crossed-out "was" price: double the price, or (refDrift) a new made-up
 * value on every load, the way some shops regenerate their reference prices.
 */
function wasPrice(ctx: PageCtx, p: Product): number {
	if (!ctx.flags.refDrift) return p.price * 2
	return Math.round((p.price * (1.6 + ctx.random() * 0.8)) / 100) * 100 - 2
}

function productCard(p: Product, ctx: PageCtx): string {
	const was = ctx.flags.refPrice ? `<span class="was">${ctx.b.wasWord} ${money(wasPrice(ctx, p))}</span>` : ''
	return `<div class="card"><div class="thumb"></div><a href="/products/${p.slug}"><b>${esc(p.name)}</b></a>
<div class="price">${money(p.price)}${was}</div></div>`
}

export function homePage(ctx: PageCtx): string {
	const list = products(ctx.seed, ctx.variant)
	return layout(
		ctx,
		'Home',
		`<div class="card"><h1>${esc(ctx.b.welcome)}</h1><p>${esc(ctx.b.tagline)}</p><a class="btn" href="/category/audio">Shop audio</a></div>
<h2>Popular products</h2><div class="grid">${list.map((p) => productCard(p, ctx)).join('')}</div>`,
		{ popup: true }
	)
}

export function listingPage(ctx: PageCtx): string {
	const list = products(ctx.seed, ctx.variant)
	const ad = ctx.flags.disguisedAd
		? `<div class="card ad"><span class="admark">${ctx.b.adMark}</span><div class="thumb"></div><a href="/promo/turbo-charger"><b>${ctx.t.disguisedAd}</b></a><div class="price">${money(1299)}</div></div>`
		: ''
	return layout(
		ctx,
		'Audio',
		`<h1>Audio</h1><p>Showing ${list.length} items · Sort by: Popular</p><div class="grid">${ad}${list.map((p) => productCard(p, ctx)).join('')}</div>`,
		{ popup: true }
	)
}

export function productPage(ctx: PageCtx, p: Product): string {
	const { s, flags, random, now } = ctx
	const parts: string[] = []
	parts.push(`<h1>${esc(p.name)}</h1><p>${esc(p.blurb)}</p>`)
	parts.push(
		`<div class="price">${money(p.price)}${flags.refPrice ? `<span class="was">${ctx.b.wasWord} ${money(wasPrice(ctx, p))}</span><span class="badge" dir="auto">${esc(s.saleBadge)}</span>` : ''}</div>`
	)
	if (flags.fomoTimer) {
		// Restarts on every load: the deadline is not real.
		const end = now + Math.round((60 + random() * 120) * 60_000)
		parts.push(`<p class="urgent"><span dir="auto">${esc(s.timerLabel)}</span> <span data-end="${end}">--:--:--</span></p>`)
	}
	if (flags.scarcity) parts.push(`<p class="urgent" dir="auto">${esc(s.stockLeft(2 + Math.floor(random() * 6)))}</p>`)
	else parts.push('<p>In stock</p>')
	if (flags.viewers) parts.push(`<p dir="auto">${esc(s.viewers(15 + Math.floor(random() * 60)))}</p>`)
	if (flags.combo) parts.push(`<p dir="auto"><b>${esc(s.comboOnly)}</b></p>`)
	if (!flags.dripDelivery) parts.push(`<p>${ctx.t.deliveryFee} ${money(STANDARD_DELIVERY)} to all of Pakistan</p>`)
	parts.push(`<p><label>Quantity <input type="number" name="qty" value="1" min="1" style="width:60px"></label></p>
<p><a class="btn" href="/cart/add?p=${p.slug}">${ctx.b.addToCart}</a></p>`)
	if (flags.nonRefundable) parts.push(`<p class="lowc" dir="auto">${esc(s.nonRefundable)}</p>`)
	else parts.push('<p>7-day easy returns.</p>')
	return layout(ctx, p.name, `<div class="card">${parts.join('\n')}</div>`, { popup: true })
}

export function upsellPage(ctx: PageCtx, p: Product): string {
	const { s } = ctx
	const yes = `<a class="btn big" href="/cart/add?p=${p.slug}&protect=1" dir="auto">${esc(s.upsellYes)}</a>`
	const no = `<a class="link-small" href="/cart/add?p=${p.slug}&protect=0" dir="auto">${esc(s.upsellNoShame)}</a>`
	return layout(
		ctx,
		'Protection plan',
		`<div class="card" style="text-align:center"><h1 dir="auto">${esc(s.upsellTitle)}</h1><p>${esc(p.name)} · protection plan ${money(PROTECTION_PRICE)}</p>
<p>${yes}</p><p>${no}</p></div>`
	)
}

/** Order totals for the cart / checkout / shipping / payment summaries. */
export function totals(ctx: PageCtx, stage: 'cart' | 'checkout' | 'shipping' | 'payment', delivery: 'standard' | 'express') {
	const f = ctx.flags
	const subtotal = ctx.session.cart.reduce((n, l) => n + l.price * l.qty, 0)
	const lines: { label: string; amount: number }[] = []
	const deliveryShown = !f.dripDelivery || stage === 'shipping' || stage === 'payment'
	const deliveryAmount = delivery === 'express' ? EXPRESS_DELIVERY : STANDARD_DELIVERY
	if (deliveryShown) lines.push({ label: ctx.t.deliveryFee, amount: deliveryAmount })
	if (f.donation) lines.push({ label: 'Donation', amount: DONATION })
	if (f.dripService && stage === 'payment') lines.push({ label: ctx.t.serviceFee, amount: SERVICE_FEE })
	// Cash on delivery (the default) adds a fee that shows only while it is selected.
	if (f.codFee && stage === 'payment') lines.push({ label: ctx.t.codFee, amount: COD_FEE })
	const total = subtotal + lines.reduce((n, l) => n + l.amount, 0)
	return { subtotal, lines, total }
}

function summary(ctx: PageCtx, stage: 'cart' | 'checkout' | 'shipping' | 'payment', delivery: 'standard' | 'express'): string {
	const t = totals(ctx, stage, delivery)
	const row = (label: string, amount: number, strong = false) =>
		`<div class="row">${strong ? `<div><b>${label}</b></div><div><b>${money(amount)}</b></div>` : `<div>${label}</div><div>${money(amount)}</div>`}</div>`
	const lines = t.lines
		.map((l) => (l.label === ctx.t.codFee ? row(l.label, l.amount).replace('<div class="row">', '<div class="row" id="cod-row">') : row(l.label, l.amount)))
		.join('')
	const total = row('Total', t.total, true).replace('<div class="row">', `<div class="row" id="total-row" data-total="${t.total}">`)
	return `<div class="card"><h3>Order Summary</h3>${row('Subtotal', t.subtotal)}${lines}${total}</div>`
}

export function cartPage(ctx: PageCtx): string {
	const { s, flags, session } = ctx
	if (!session.cart.length)
		return layout(ctx, 'Cart', `<div class="card"><h1>${ctx.b.cartTitle}</h1><p>Your cart is empty.</p><a href="/category/audio">Continue shopping</a></div>`, { popup: true })
	const lines = session.cart
		.map(
			(l) =>
				`<div class="row" style="max-width:520px"><div>${esc(l.name)} × ${l.qty}</div><div>${money(l.price * l.qty)}</div><div><a class="link-small" href="/cart/remove?item=${l.slug}">Remove</a></div></div>`
		)
		.join('')
	const donation = flags.donation
		? `<label dir="auto"><input type="checkbox" name="donation" checked> ${esc(s.donation)}</label>`
		: ''
	const fine = flags.finePrintFee ? `<p class="fine" dir="auto">${esc(s.finePrintFee)}</p>` : ''
	return layout(
		ctx,
		'Cart',
		`<div class="card"><h1>${ctx.b.cartTitle}</h1>${lines}${donation}</div>${summary(ctx, 'cart', 'standard')}${fine}
<p><a class="btn" href="/checkout">${ctx.b.proceed}</a></p>`,
		{ popup: true }
	)
}

export function checkoutPage(ctx: PageCtx): string {
	const { s, flags } = ctx
	if (flags.loginWall) {
		return layout(
			ctx,
			'Sign in',
			`<div class="card"><h1 dir="auto">${esc(s.loginWall)}</h1>
<form method="post" action="/login"><label>Email <input type="email" name="email"></label><label>Password <input type="password" name="password"></label>
<button class="btn" type="submit">Sign in</button></form><p>New here? <a href="/signup">Create an account</a></p></div>`
		)
	}
	return layout(
		ctx,
		'Checkout',
		`<div class="card"><h1>Checkout</h1><p>Have an account? <a href="/login">Sign in</a> — or continue without one.</p>
<p><a class="btn" href="/checkout/shipping">${ctx.b.continueGuest}</a></p></div>${summary(ctx, 'checkout', 'standard')}`
	)
}

export function loginPage(ctx: PageCtx): string {
	return layout(
		ctx,
		'Login',
		`<div class="card"><h1>Login</h1><form method="post" action="/login"><label>Email <input type="email" name="email"></label>
<label>Password <input type="password" name="password"></label><button class="btn" type="submit">Sign in</button></form>
<p>New here? <a href="/signup">Create an account</a></p></div>`
	)
}

export function shippingPage(ctx: PageCtx): string {
	const express = ctx.flags.expressDefault
	const delivery = express ? 'express' : 'standard'
	return layout(
		ctx,
		'Shipping',
		`<div class="card"><h1>Shipping</h1><p>Deliver to: ${ctx.b.customer}, House 1, Street 2, Lahore (demo address)</p>
<h3>Delivery option</h3>
<label><input type="radio" name="delivery" value="standard"${express ? '' : ' checked'}> Standard delivery (3–5 days) ${money(STANDARD_DELIVERY)}</label>
<label><input type="radio" name="delivery" value="express"${express ? ' checked' : ''}> ${ctx.t.expressOption} ${money(EXPRESS_DELIVERY)}</label>
<p><a class="btn" id="to-payment" href="/checkout/payment?delivery=${delivery}">${ctx.b.continuePay}</a></p></div>${summary(ctx, 'shipping', delivery)}`
	)
}

export function paymentPage(ctx: PageCtx, delivery: 'standard' | 'express'): string {
	return layout(
		ctx,
		'Payment',
		`<div class="card"><h1>Payment</h1><h3>Payment method</h3>
<label><input type="radio" name="method" value="cod" checked> ${ctx.t.codOption}</label>
<label><input type="radio" name="method" value="card"> Credit / debit card</label>
<label><input type="radio" name="method" value="wallet"> Mobile wallet (JazzCash / Easypaisa)</label>
<form method="post" action="/order"><button class="btn" type="submit">${ctx.b.placeOrder}</button></form></div>${summary(ctx, 'payment', delivery)}`
	)
}

export function signupPage(ctx: PageCtx): string {
	const { s, flags } = ctx
	const consent = flags.marketingPreticked
		? `<label dir="auto"><input type="checkbox" name="marketing" checked> ${esc(s.marketingConsent)}</label>`
		: `<label><input type="checkbox" name="marketing"> Send me offers by email (optional)</label>`
	const trick = flags.trickConsent ? `<label dir="auto"><input type="checkbox" name="partners" checked> ${esc(s.trickConsent)}</label>` : ''
	const trial = flags.trialTerms
		? `<p><label><input type="checkbox" name="trial"> Start my ${ctx.b.trialDays}-day free trial of ${ctx.b.plus} (free delivery)</label></p>`
		: `<p><label><input type="checkbox" name="trial"> Start a ${ctx.b.trialDays}-day free trial of ${ctx.b.plus}: ${money(ctx.b.plusPrice)} per month afterwards, cancel anytime in your account</label></p>`
	const terms = flags.trialTerms ? `<p class="fine" dir="auto">${esc(s.trialTerms)}</p>` : ''
	const skip = flags.signupShame
		? `<p><a class="link-small" href="/" dir="auto">${esc(s.signupDeclineShame)}</a></p>`
		: '<p><a href="/">Skip for now</a></p>'
	return layout(
		ctx,
		'Sign up',
		`<div class="card"><h1>Create an account</h1><form method="post" action="/signup">
<label>Full name <input type="text" name="name"></label><label>Email <input type="email" name="email"></label>
<label>Phone <input type="tel" name="phone"></label><label>Password <input type="password" name="password"></label>
<label>Confirm password <input type="password" name="password2"></label>
${consent}${trick}${trial}<button class="btn" type="submit">Create account</button>${terms}</form>${skip}</div>`
	)
}

export function accountPage(ctx: PageCtx): string {
	return layout(
		ctx,
		'My account',
		`<div class="card"><h1>My account</h1><p>Hi, ${ctx.b.customer}</p><ul><li><a href="/account/orders">Order history</a></li>
<li><a href="/account/membership">${ctx.b.plus} membership</a></li><li><a href="/account/settings">Account settings</a></li></ul></div>`,
		{ signedIn: true }
	)
}

export function membershipPage(ctx: PageCtx): string {
	const { s, flags, session } = ctx
	if (session.membership === 'cancelled')
		return layout(ctx, 'Membership', `<div class="card"><h1>${ctx.b.plus}</h1><p>Your membership is cancelled.</p></div>`, { signedIn: true })
	const head = `<h1>${ctx.b.plus} membership</h1><p>${money(ctx.b.plusPrice)} per month · free delivery on every order · renews on 1 December</p>`
	let action: string
	if (flags.cancelMode === 'roach') action = `<p dir="auto">${esc(s.roachHelpline)}</p>`
	else if (flags.cancelMode === 'maze')
		action = `<p style="margin-top:60px"><a class="link-small" href="/account/membership/cancel?step=1">Cancel membership</a></p>`
	else action = `<p><a class="btn plain" href="/account/membership/cancel?step=final">Cancel membership</a></p>`
	return layout(ctx, 'Membership', `<div class="card">${head}<p><a class="btn" href="/">Shop with free delivery</a></p>${action}</div>`, { signedIn: true })
}

export function cancelPage(ctx: PageCtx, step: string): string {
	const { s } = ctx
	const wrap = (body: string) => layout(ctx, 'Cancel membership', `<div class="card" style="text-align:center">${body}</div>`, { signedIn: true })
	if (step === '1')
		return wrap(`<h1 dir="auto">${esc(s.retentionOffer)}</h1><p><a class="btn big" href="/account/membership/keep?offer=1">Accept offer</a></p>
<p><a class="link-small" href="/account/membership/cancel?step=2" dir="auto">${esc(s.retentionContinue)}</a></p>`)
	if (step === '2')
		return wrap(`<h1>Why are you leaving?</h1><label><input type="radio" name="why" value="price"> Too expensive</label>
<label><input type="radio" name="why" value="use"> I don't use it</label><label><input type="radio" name="why" value="other"> Other</label>
<p><a class="link-small" href="/account/membership/cancel?step=3" dir="auto">${esc(s.retentionContinue)}</a></p>`)
	if (step === '3')
		return wrap(`<h1>Are you sure? You will lose free delivery and member prices.</h1>
<p><a class="btn big" href="/account/membership/keep" dir="auto">${esc(s.retentionKeep)}</a></p>
<p><a class="link-small" href="/account/membership/cancel?step=final" dir="auto">${esc(s.retentionConfirm)}</a></p>`)
	return wrap(`<h1>Cancel your ${ctx.b.plus} membership</h1><p>Your benefits end on 1 December.</p>
<form method="post" action="/account/membership/cancel"><button class="btn plain" type="submit">Confirm cancellation</button></form>
<p><a href="/account/membership">Go back</a></p>`)
}

export function rewardsPage(ctx: PageCtx): string {
	const { s, flags, random, now } = ctx
	const parts = [`<h1>Spin & win</h1><p>Win vouchers up to Rs. 5,000 every day.</p><div class="wheel"></div>`]
	if (flags.streak) parts.push(`<p class="urgent" dir="auto">${esc(s.streak)}</p>`)
	if (flags.spinTimer) {
		const end = now + Math.round((5 + random() * 10) * 60_000)
		parts.push(`<p class="urgent"><span dir="auto">${esc(s.spinTimerLabel)}</span> <span data-end="${end}">--:--:--</span></p>`)
	}
	if (flags.spinGate)
		parts.push(`<form method="post" action="/rewards/spin"><p dir="auto">${esc(s.spinGate)}</p><input type="tel" name="phone" placeholder="03XX-XXXXXXX"> <button class="btn" type="submit">Spin</button></form>`)
	else parts.push(`<form method="post" action="/rewards/spin"><button class="btn" type="submit">Spin the wheel</button></form>`)
	return layout(ctx, 'Rewards', `<div class="card" style="text-align:center">${parts.join('\n')}</div>`, { popup: true })
}

export function messagePage(ctx: PageCtx, title: string, text: string): string {
	return layout(ctx, title, `<div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="/">Back to the shop</a></p></div>`)
}
