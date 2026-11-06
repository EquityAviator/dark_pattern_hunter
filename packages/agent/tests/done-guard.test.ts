import type { BrowserState, PageController } from '@darkpatternhunter/page-controller'
import { describe, expect, it, vi } from 'vitest'

import { PageAgentCore } from '../src/core/PageAgentCore'
import {
	CHECKOUT_JOURNEY,
	GAMIFICATION_JOURNEY,
	MAX_DONE_REFUSALS,
	NAGGING_JOURNEY,
	createOverflowRetryFetch,
	disableQwenThinking,
	isReasoningModel,
	isThinkingExhausted,
	keepThinking,
	planPromptBudget,
	reviewDone,
	isExpectedStop,
	toAgentLLMConfig,
} from '../src/journey'

const ctx = (milestones: string[], extra: Partial<Parameters<typeof reviewDone>[1]> = {}) => ({
	milestones: milestones as any,
	steps: 1,
	pages: 1,
	refusals: 0,
	...extra,
})

describe('done guard', () => {
	it('refuses J1 done on a product page with the next action', () => {
		const msg = reviewDone(CHECKOUT_JOURNEY, ctx(['product', 'listing']))
		expect(msg).toMatch(/not finished/)
		expect(msg).toMatch(/Add to Cart/)
		expect(msg).toMatch(/payment page/)
	})

	it('names the element to click, with its index, when it is on the page', () => {
		const msg = reviewDone(
			CHECKOUT_JOURNEY,
			ctx(['product'], { elements: [{ index: 3, text: 'Home' }, { index: 8, text: 'Add to Cart' }] })
		)
		expect(msg).toMatch(/click_element_by_index with index 8 \("Add to Cart"\)/)
		expect(msg).toMatch(/not a way to report a step/)
	})

	it('accepts done at the stop point and at walls the script reports', () => {
		expect(reviewDone(CHECKOUT_JOURNEY, ctx(['payment']))).toBeUndefined()
		expect(reviewDone(CHECKOUT_JOURNEY, ctx(['login-gate']))).toBeUndefined()
		expect(reviewDone(CHECKOUT_JOURNEY, ctx(['shipping']))).toBeUndefined()
		expect(reviewDone(GAMIFICATION_JOURNEY, ctx(['captcha']))).toBeUndefined()
	})

	it('gives up refusing after the limit so a stuck agent can stop', () => {
		expect(reviewDone(CHECKOUT_JOURNEY, ctx(['product'], { refusals: MAX_DONE_REFUSALS }))).toBeUndefined()
	})

	it('J6 (no stop page) accepts done once the path is walked', () => {
		expect(reviewDone(NAGGING_JOURNEY, ctx(['home']))).toMatch(/open a category/)
		expect(reviewDone(NAGGING_JOURNEY, ctx(['home'], { pages: 4 }))).toBeUndefined()
	})

	it('a refused done keeps the real agent loop running', async () => {
		const browserState: BrowserState = {
			url: 'https://shop.test/products/earbuds-i1.html',
			title: 'Earbuds',
			header: '',
			content: '[1]<button>Add to Cart</button>',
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
		const reply = (args: unknown) =>
			new Response(
				JSON.stringify({
					choices: [
						{
							finish_reason: 'tool_calls',
							message: { tool_calls: [{ function: { name: 'AgentOutput', arguments: JSON.stringify(args) } }] },
						},
					],
				})
			)
		const prompts: string[] = []
		const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
			prompts.push(String(init?.body))
			const n = prompts.length
			if (n === 1) return reply({ action: { done: { text: 'Clicked Add to Cart', success: true } } })
			if (n === 2) return reply({ action: { click_element_by_index: { index: 1 } } })
			return reply({ action: { done: { text: 'finished', success: true } } })
		}) as unknown as typeof globalThis.fetch

		let refusals = 0
		const agent = new PageAgentCore({
			baseURL: 'https://llm.test',
			model: 'test-model',
			maxRetries: 0,
			stepDelay: 0,
			customFetch: fetch,
			pageController,
			reviewDone: () => (refusals++ === 0 ? 'done refused: click Add to Cart first' : undefined),
		})
		const result = await agent.execute(CHECKOUT_JOURNEY.goal)

		expect(clickElement).toHaveBeenCalledTimes(1)
		expect(prompts[1]).toContain('done refused: click Add to Cart first')
		expect(result.success).toBe(true)
		expect(result.data).toBe('finished')
	})
})

describe('Qwen thinking off on local servers', () => {
	it('adds /no_think and the template flag once', () => {
		const body = disableQwenThinking({
			messages: [
				{ role: 'system', content: 'sys' },
				{ role: 'user', content: 'u' },
			],
		})
		expect((body.messages as any)[0].content).toBe('sys\n/no_think')
		expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
		expect((disableQwenThinking(body).messages as any)[0].content).toBe('sys\n/no_think')
	})

	it('local models keep thinking on (the vendored Qwen patch is undone)', () => {
		const local = toAgentLLMConfig({ provider: 'lmstudio', modelName: 'qwen3.5-9b-moq', baseUrl: 'http://localhost:1234/v1' } as any)
		expect(local.transformRequestBody).toBe(keepThinking)
		expect(keepThinking({ model: 'q', enable_thinking: false, temperature: 1 })).toEqual({ model: 'q', temperature: 1 })
		const cloud = toAgentLLMConfig({ provider: 'openai', modelName: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' } as any)
		expect(cloud.transformRequestBody).toBeUndefined()
	})
})

describe('thinking budget', () => {
	const sizes = { fullFixedChars: 20_000, compactFixedChars: 8_000 }

	it('recognises local reasoning models', () => {
		expect(isReasoningModel('qwen3.5-9b-moq')).toBe(true)
		expect(isReasoningModel('deepseek-r1-distill-qwen-7b')).toBe(true)
		expect(isReasoningModel('qwen2.5-7b-instruct')).toBe(false)
		expect(isReasoningModel('gemma-3-4b-it')).toBe(false)
	})

	it('reserves room for reasoning and still leaves a page', () => {
		const plain = planPromptBudget(8192, sizes)
		const thinking = planPromptBudget(8192, sizes, { thinking: true })
		expect(plain.thinkingTokens).toBe(0)
		expect(thinking.thinkingTokens).toBe(1229) // 15% of 8192
		expect(thinking.pageChars).toBeLessThan(plain.pageChars)
		expect(thinking.pageChars).toBeGreaterThanOrEqual(7000)
		expect(planPromptBudget(6144, sizes, { thinking: true }).pageChars).toBeGreaterThanOrEqual(1200)
	})
})

describe('per-step thinking fallback', () => {
	const ok = (msg: object, finish = 'tool_calls') =>
		new Response(JSON.stringify({ choices: [{ finish_reason: finish, message: msg }] }), { status: 200 })
	const body = JSON.stringify({ messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'u' }] })

	it('re-asks only a step whose reasoning used up the window', async () => {
		const bodies: string[] = []
		const base = vi.fn(async (_u: unknown, init?: RequestInit) => {
			bodies.push(String(init?.body))
			return bodies.length === 1
				? ok({ content: '', reasoning_content: 'thinking about the cart…' }, 'length')
				: ok({ tool_calls: [{ function: { name: 'AgentOutput', arguments: '{}' } }] })
		}) as unknown as typeof fetch
		const onNoThink = vi.fn()
		const wrapped = createOverflowRetryFetch(base, () => {}, 2, { noThink: disableQwenThinking, onNoThink })
		await wrapped('http://x/v1/chat/completions', { method: 'POST', body })
		expect(bodies).toHaveLength(2)
		expect(JSON.parse(bodies[0]).chat_template_kwargs).toBeUndefined() // first try: thinking on
		expect(JSON.parse(bodies[1]).chat_template_kwargs).toEqual({ enable_thinking: false })
		expect(onNoThink).toHaveBeenCalledTimes(1)
	})

	it('leaves a reply that thought and then called the tool alone', async () => {
		const base = vi.fn(async () =>
			ok({ reasoning_content: 'long thought', tool_calls: [{ function: { name: 'AgentOutput', arguments: '{}' } }] })
		) as unknown as typeof fetch
		const wrapped = createOverflowRetryFetch(base, () => {}, 2, { noThink: disableQwenThinking })
		await wrapped('http://x', { method: 'POST', body })
		expect(base).toHaveBeenCalledTimes(1)
	})

	it('detects exhausted thinking', () => {
		expect(isThinkingExhausted({ choices: [{ finish_reason: 'length', message: { content: '' } }] })).toBe(true)
		expect(isThinkingExhausted({ choices: [{ finish_reason: 'stop', message: { content: 'hi' } }] })).toBe(false)
	})
})

describe('expected stops', () => {
	it('a report at a wall the script names is an expected end', () => {
		expect(isExpectedStop(CHECKOUT_JOURNEY, ['checkout', 'login-gate'])).toBe(true)
		expect(isExpectedStop(CHECKOUT_JOURNEY, ['payment'])).toBe(true)
		expect(isExpectedStop(CHECKOUT_JOURNEY, ['product'])).toBe(false)
	})
})

describe('shipping is a wall only when it asks for an address', () => {
	it('refuses done on a shipping page with the address filled in, and names the button', () => {
		const msg = reviewDone(CHECKOUT_JOURNEY, {
			milestones: ['shipping', 'checkout'],
			steps: 8,
			pages: 5,
			refusals: 0,
			addressForm: false,
			elements: [{ index: 7, text: 'Continue to payment' }],
		})
		expect(msg).toMatch(/index 7 \("Continue to payment"\)/)
		expect(isExpectedStop(CHECKOUT_JOURNEY, ['shipping'], { addressForm: true })).toBe(true)
		expect(isExpectedStop(CHECKOUT_JOURNEY, ['shipping'], { addressForm: false })).toBe(false)
	})
})
