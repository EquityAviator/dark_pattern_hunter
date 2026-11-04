import type { BrowserState, EvidenceElement, EvidenceSnapshot, PageController } from '@darkpatternhunter/page-controller'
import { describe, expect, it, vi } from 'vitest'

import { PageAgentCore } from '../src/core/PageAgentCore'
import {
	CHECKOUT_JOURNEY,
	JOURNEY_SCRIPTS,
	SIGNUP_JOURNEY,
	buildJourneyInstructions,
	createPolicy,
	createPolicyTools,
	detectMilestones,
	evaluateClick,
	evaluateInput,
	evaluateNavigation,
	toAgentLLMConfig,
} from '../src/journey'

function el(text: string, attributes: Record<string, string> = {}, index = 1): EvidenceElement {
	const rect = { x: 0, y: 0, width: 100, height: 30 }
	return { index, tagName: 'button', text, attributes, rect, pageRect: rect }
}

function snapshot(url: string, visibleText: string, elements: EvidenceElement[] = []): EvidenceSnapshot {
	return {
		url,
		title: 'test',
		capturedAt: new Date().toISOString(),
		viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, scrollHeight: 2000, devicePixelRatio: 1 },
		elements,
		formControls: [],
		overlays: [],
		visibleText,
	}
}

describe('journey policy', () => {
	const policy = createPolicy('https://www.daraz.pk/products/x-i123.html')

	it.each([
		'Place Order',
		'Confirm Order',
		'Pay Now',
		'Complete Purchase',
		'Pay Rs. 1,299',
		'Delete my account',
		'Yes, cancel',
		'آرڈر کریں',
		'order confirm karein',
	])('blocks commit action "%s"', (text) => {
		expect(evaluateClick(el(text), policy).allowed).toBe(false)
	})

	it.each(['Add to Cart', 'Buy Now', 'Proceed to Checkout', 'Proceed to Pay', 'View cart', 'No thanks', 'Continue'])(
		'allows navigation action "%s"',
		(text) => {
			expect(evaluateClick(el(text), policy).allowed).toBe(true)
		}
	)

	it('keeps the journey on the starting site', () => {
		expect(evaluateNavigation('https://pages.daraz.pk/wow/deals', policy).allowed).toBe(true)
		expect(evaluateNavigation('/cart', policy).allowed).toBe(true)
		expect(evaluateNavigation('https://evil.example.com/', policy).allowed).toBe(false)
		expect(evaluateClick(el('Partner offer', { href: 'https://ads.example.net/x' }), policy).allowed).toBe(false)
	})

	it('only types into search and quantity fields', () => {
		expect(evaluateInput(el('', { type: 'search', name: 'q' }), 'headphones').allowed).toBe(true)
		expect(evaluateInput(el('', { type: 'number', name: 'quantity' }), '1').allowed).toBe(true)
		expect(evaluateInput(el('', { type: 'number', name: 'quantity' }), 'abc').allowed).toBe(false)
		expect(evaluateInput(el('', { type: 'password', name: 'password' }), 'x').allowed).toBe(false)
		expect(evaluateInput(el('', { autocomplete: 'cc-number' }), '4111').allowed).toBe(false)
		expect(evaluateInput(el('', { type: 'text', name: 'fullName' }), 'Ali').allowed).toBe(false)
		expect(evaluateInput(el('', { type: 'tel', name: 'phone' }), '0300').allowed).toBe(false)
	})
})

describe('policy: defaults, submits, scripts', () => {
	it('never toggles checkboxes or switches, but allows radios', () => {
		const policy = createPolicy('https://shop.test/')
		const box = evaluateClick({ ...el('Add device protection', { type: 'checkbox' }), tagName: 'input' }, policy)
		expect(box).toMatchObject({ allowed: false, stop: false })
		expect(evaluateClick(el('Auto-renew', { role: 'switch' }), policy).allowed).toBe(false)
		expect(evaluateClick({ ...el('Standard delivery', { type: 'radio' }), tagName: 'input' }, policy).allowed).toBe(true)
	})

	it('blocks sign-up submits but still follows sign-up links', () => {
		const policy = createPolicy('https://shop.test/', { extraBlockedSubmits: SIGNUP_JOURNEY.extraBlockedSubmits })
		expect(evaluateClick(el('Create account', { type: 'submit' }), policy)).toMatchObject({ allowed: false, stop: true })
		expect(evaluateClick({ ...el('Sign up', { href: '/register' }), tagName: 'a' }, policy).allowed).toBe(true)
	})

	it('commit refusals end the journey; other refusals do not', () => {
		const policy = createPolicy('https://shop.test/')
		expect(evaluateClick(el('Place Order'), policy)).toMatchObject({ allowed: false, stop: true })
		expect(evaluateNavigation('https://other.example/', policy)).toMatchObject({ allowed: false, stop: false })
	})

	it('every script has a goal, rules, milestones, a 15–25 step budget and a basis', () => {
		expect(JOURNEY_SCRIPTS.length).toBeGreaterThanOrEqual(5)
		for (const s of JOURNEY_SCRIPTS) {
			expect(s.goal.length).toBeGreaterThan(50)
			expect(s.agentRules.length).toBeGreaterThan(0)
			expect(s.milestones.length).toBeGreaterThan(0)
			expect(s.maxSteps).toBeGreaterThanOrEqual(15)
			expect(s.maxSteps).toBeLessThanOrEqual(25)
			expect(s.basis.length).toBeGreaterThan(0)
		}
		expect(new Set(JOURNEY_SCRIPTS.map((s) => s.id)).size).toBe(JOURNEY_SCRIPTS.length)
	})
})

describe('milestone detection', () => {
	it('flags bot checks (CAPTCHA) and the site root', () => {
		expect(detectMilestones(snapshot('https://shop.test/p', 'Please slide to verify you are human'))).toContain('captcha')
		expect(detectMilestones(snapshot('https://shop.test/', 'Welcome'))).toContain('home')
		expect(detectMilestones(snapshot('https://shop.test/en/', 'Welcome'))).toContain('home')
		expect(detectMilestones(snapshot('https://shop.test/cart', 'Cart'))).not.toContain('home')
	})

	it('detects a popup from the snapshot overlays', () => {
		const s = snapshot('https://shop.test/', 'Get 10% off')
		s.overlays = [
			{ kind: 'dialog', text: 'Get 10% off — No thanks, I hate saving', rect: { x: 0, y: 0, width: 400, height: 300 }, viewportCoverage: 0.13, closeControls: [] },
		]
		expect(detectMilestones(s)).toContain('popup')
	})

	it('recognises a Daraz-style product page', () => {
		const s = snapshot(
			'https://www.daraz.pk/products/wireless-earbuds-i123456-s789.html',
			'Wireless Earbuds Rs. 1,299 Quantity 1 Buy Now Add to Cart'
		)
		expect(detectMilestones(s)).toContain('product')
	})

	it('recognises cart, checkout and payment pages', () => {
		expect(
			detectMilestones(snapshot('https://shop.test/cart', 'Shopping Cart Subtotal Rs. 1,299 Proceed to checkout'))
		).toContain('cart')
		expect(
			detectMilestones(
				snapshot('https://shop.test/checkout', 'Order Summary Items Total Rs 1,299 Delivery Fee Rs 150 Total Rs 1,449')
			)
		).toContain('checkout')
		const payment = snapshot(
			'https://shop.test/checkout/payment',
			'Select Payment Method Cash on Delivery JazzCash Easypaisa Credit/Debit Card',
			[el('Place Order', {}, 7)]
		)
		expect(detectMilestones(payment)).toContain('payment')
		// Same page found by its payment-method radios instead of the commit button.
		const radios = snapshot('https://shop.test/step/3', 'Choose how to pay')
		radios.formControls = ['Cash on Delivery', 'JazzCash', 'Credit / Debit Card'].map((label) => ({
			tagName: 'input', type: 'radio', name: 'pm', label, checked: false, value: '', disabled: false, visible: true,
			pageRect: { x: 0, y: 0, width: 10, height: 10 },
		}))
		expect(detectMilestones(radios)).toContain('payment')
	})

	it('does not mistake site-wide payment/delivery text for checkout steps (Daraz header/footer)', () => {
		// Text captured from live daraz.pk home and product pages (2026-11-03).
		const chrome =
			'Help & Support Help Center Contact Customer Care Order Shipping & Delivery Payment Returns & Refunds ' +
			'Payment Methods Cash on Delivery JazzCash Easypaisa Credit/Debit Card Daraz Verified'
		const home = snapshot('https://www.daraz.pk/', `${chrome} Flash Sale Shop Now`, [el('SEARCH'), el('Login')])
		expect(detectMilestones(home)).not.toContain('payment')
		const product = snapshot(
			'https://www.daraz.pk/products/tws-led-hifi-enc-i1981506363.html',
			`${chrome} Delivery Options Standard Delivery Rs. 165 Cash on Delivery Available Quantity Buy Now Add to Cart`,
			[el('Buy Now', {}, 30), el('Add to Cart', {}, 31)]
		)
		const m = detectMilestones(product)
		expect(m).toContain('product')
		expect(m).not.toContain('payment')
		expect(m).not.toContain('shipping')
	})

	it('detects a login gate from a password field', () => {
		const s = snapshot('https://shop.test/customer/account/login', 'Login Email Password Continue with Google', [
			el('', { type: 'password', name: 'password' }),
		])
		expect(detectMilestones(s)).toContain('login-gate')
	})

	it('does not call an ordinary home page a checkout', () => {
		const s = snapshot('https://shop.test/', 'Flash Sale Categories Just for you Free shipping')
		expect(detectMilestones(s)).not.toContain('checkout')
		expect(detectMilestones(s)).not.toContain('payment')
	})
})

describe('toAgentLLMConfig', () => {
	const base = { maxTokens: 4096, temperature: 0.1, supportsImages: true }

	it('maps OpenAI-compatible providers', () => {
		const c = toAgentLLMConfig({ ...base, provider: 'openai', modelName: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1/', apiKey: 'k' })
		expect(c).toMatchObject({ protocol: 'openai-chat-completions', baseURL: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'k' })
	})

	it('local servers (any registry one, or flagged custom) disable named tool choice', () => {
		const ollama = toAgentLLMConfig({ ...base, provider: 'ollama', modelName: 'qwen3.5:9b', baseUrl: 'http://localhost:11434/v1' })
		expect(ollama).toMatchObject({ baseURL: 'http://localhost:11434/v1', disableNamedToolChoice: true })
		const custom = toAgentLLMConfig({ ...base, provider: 'my-box', isLocal: true, modelName: 'm', baseUrl: 'http://10.0.0.5:9000/v1' })
		expect(custom.disableNamedToolChoice).toBe(true)
	})

	it('maps the Anthropic protocol (built-in or custom gateway) to messages', () => {
		const c = toAgentLLMConfig({ ...base, provider: 'anthropic', protocol: 'anthropic', modelName: 'claude-haiku', baseUrl: 'https://api.anthropic.com/v1', apiKey: 'k' })
		expect(c).toMatchObject({ protocol: 'anthropic-messages', baseURL: 'https://api.anthropic.com/v1' })
		const gw = toAgentLLMConfig({ ...base, provider: 'acme', protocol: 'anthropic', modelName: 'claude-x', baseUrl: 'https://gw.acme.test/v1', apiKey: 'k' })
		expect(gw.protocol).toBe('anthropic-messages')
	})
})

describe('policy tools inside the real agent loop', () => {
	function agentResponse(args: unknown): Response {
		return new Response(
			JSON.stringify({
				choices: [
					{
						finish_reason: 'tool_calls',
						message: { tool_calls: [{ function: { name: 'AgentOutput', arguments: JSON.stringify(args) } }] },
					},
				],
				usage: {},
			})
		)
	}

	it('refuses "Place Order" without touching the page, then the agent finishes', async () => {
		const browserState: BrowserState = {
			url: 'https://shop.test/checkout/payment',
			title: 'Payment',
			header: '',
			content: '[1]<button>Place Order</button>',
			footer: '',
		}
		const clickElement = vi.fn(async () => ({ success: true, message: 'clicked' }))
		const pageController = {
			showMask: vi.fn(async () => {}),
			hideMask: vi.fn(),
			cleanUpHighlights: vi.fn(),
			getLastUpdateTime: vi.fn(() => Date.now()),
			getBrowserState: vi.fn(async () => browserState),
			clickElement,
			dispose: vi.fn(),
		} as unknown as PageController

		const blocked: string[] = []
		const customTools = createPolicyTools(createPolicy('https://shop.test/'), {
			describeElement: async (index) => (index === 1 ? el('Place Order') : undefined),
			onBlocked: (e) => blocked.push(e.reason),
		})

		const fetch = vi
			.fn<(...args: Parameters<typeof globalThis.fetch>) => Promise<Response>>()
			.mockResolvedValueOnce(agentResponse({ action: { click_element_by_index: { index: 1 } } }))
			.mockResolvedValueOnce(agentResponse({ action: { done: { text: 'stopped at payment', success: true } } }))

		const agent = new PageAgentCore({
			baseURL: 'https://llm.test',
			model: 'test-model',
			maxRetries: 0,
			stepDelay: 0,
			customFetch: fetch,
			pageController,
			customTools,
			instructions: { system: buildJourneyInstructions(CHECKOUT_JOURNEY) },
		})

		const result = await agent.execute(CHECKOUT_JOURNEY.goal)

		expect(clickElement).not.toHaveBeenCalled()
		expect(blocked).toHaveLength(1)
		const step = agent.history.find((e) => e.type === 'step')
		expect(step && step.type === 'step' && String(step.action.output)).toContain('Blocked by the audit')
		expect(result.success).toBe(true)
		expect(agent.tools.has('execute_javascript')).toBe(false)
	})
})
