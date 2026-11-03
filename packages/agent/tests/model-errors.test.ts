import { describe, expect, it, vi } from 'vitest'

import { assertResponseOk, extractErrorMessage, isContextOverflow } from '../src/llms/chatCompletion'
import { InvokeErrorTypes } from '../src/llms/errors'
import { toRequestJson } from '../src/llms/utils'
import * as z from 'zod/v4'

import { tools as coreTools } from '../src/core/tools'
import {
	COMPACT_DROPPED_TOOLS,
	COMPACT_SYSTEM_PROMPT,
	JOURNEY_SCRIPTS,
	TOOL_SCHEMA_CHARS,
	buildJourneyInstructions,
	createOverflowRetryFetch,
	pageCharBudget,
	planPromptBudget,
	resolveContextTokens,
	trimPageContent,
} from '../src/journey'

const LM_STUDIO_OVERFLOW =
	'Trying to keep the first 9631 tokens when context the overflows. However, the model is loaded with context length of only 8192 tokens, which is not enough. Try to load the model with a larger context length, or provide a shorter input'

describe('HTTP error messages', () => {
	it('reads every provider error shape', () => {
		expect(extractErrorMessage({ error: 'bad tool schema' })).toBe('bad tool schema') // LM Studio
		expect(extractErrorMessage({ error: { message: 'Invalid model' } })).toBe('Invalid model') // OpenAI
		expect(
			extractErrorMessage({ error: { message: 'Provider returned error', metadata: { raw: 'tools not supported' } } })
		).toBe('Provider returned error (tools not supported)') // OpenRouter
		expect(extractErrorMessage([{ error: { message: 'gemini says no' } }])).toBe('gemini says no')
		expect(extractErrorMessage({ detail: 'fastapi detail' })).toBe('fastapi detail')
		expect(extractErrorMessage('plain text body')).toBe('plain text body')
	})

	it('classifies a 400 context overflow as non-retryable CONTEXT_LENGTH', async () => {
		const res = new Response(JSON.stringify({ error: LM_STUDIO_OVERFLOW }), { status: 400, statusText: 'Bad Request' })
		await expect(assertResponseOk(res)).rejects.toMatchObject({
			type: InvokeErrorTypes.CONTEXT_LENGTH,
			retryable: false,
		})
	})

	it('other 400s carry the server message and are not retried', async () => {
		const res = new Response(JSON.stringify({ error: 'Unknown parameter: tool_choice' }), {
			status: 400,
			statusText: 'Bad Request',
		})
		const err = await assertResponseOk(res).catch((e) => e)
		expect(err.type).toBe(InvokeErrorTypes.BAD_REQUEST)
		expect(err.retryable).toBe(false)
		expect(err.message).toContain('Unknown parameter: tool_choice')
	})

	it('detects overflow wording from common servers', () => {
		expect(isContextOverflow(LM_STUDIO_OVERFLOW)).toBe(true)
		expect(isContextOverflow("This model's maximum context length is 128000 tokens")).toBe(true)
		expect(isContextOverflow('prompt is too long: 210000 tokens > 200000 maximum')).toBe(true)
		expect(isContextOverflow('Invalid API key')).toBe(false)
	})
})

describe('request body', () => {
	it('replaces lone surrogates (page text cut mid-emoji)', () => {
		const json = toRequestJson({ text: 'sale \ud83d ends', ok: 'fine 😀' })
		expect(json).not.toMatch(/\\ud83d/)
		expect(JSON.parse(json)).toEqual({ text: 'sale � ends', ok: 'fine 😀' })
	})
})

describe('page budget', () => {
	it('scales with the context window and stays bounded', () => {
		expect(pageCharBudget(4096)).toBe(1200)
		expect(pageCharBudget(16384)).toBeGreaterThan(20_000)
		expect(pageCharBudget(128_000)).toBe(40_000)
	})

	it('tool schema constants cover the real tools', () => {
		const size = (names: string[]) =>
			names.reduce((n, name) => {
				const tool = coreTools.get(name)!
				const schema = z.toJSONSchema(z.object({ [name]: tool.inputSchema }).describe(tool.description), {
					target: 'openapi-3.0',
				})
				return n + JSON.stringify(schema).length
			}, 0)
		const all = [...coreTools.keys()]
		const kept = all.filter((n) => !(COMPACT_DROPPED_TOOLS as readonly string[]).includes(n))
		// + ~1.1K for the extension's tab tools (open / switch / close tab)
		expect(size(all) + 1100).toBeLessThanOrEqual(TOOL_SCHEMA_CHARS.full)
		expect(size(kept) + 800).toBeLessThanOrEqual(TOOL_SCHEMA_CHARS.compact)
	})

	it('6K-8K local models get the compact prompt with room for a real page', () => {
		for (const script of JOURNEY_SCRIPTS) {
			const sizes = {
				fullFixedChars: 9072 + buildJourneyInstructions(script).length + script.goal.length + TOOL_SCHEMA_CHARS.full,
				compactFixedChars:
					COMPACT_SYSTEM_PROMPT.length +
					buildJourneyInstructions(script, { compact: true }).length +
					script.goal.length +
					TOOL_SCHEMA_CHARS.compact,
			}
			const at6k = planPromptBudget(6144, sizes)
			const at8k = planPromptBudget(8192, sizes)
			expect(at6k.compact).toBe(true)
			expect(at6k.historySteps).toBe(3)
			expect(at6k.pageChars).toBeGreaterThanOrEqual(5000)
			expect(at8k.pageChars).toBeGreaterThanOrEqual(11_000)
			// Everything together stays inside the window (chars/3 is a pessimistic token count).
			const worstTokens = (sizes.compactFixedChars + 600 + at6k.pageChars) / 3 + 3 * 110 + 600
			expect(worstTokens).toBeLessThan(6144)
			expect(planPromptBudget(32_768, sizes).compact).toBe(false)
		}
	})

	it('keeps indexed lines before plain text and marks the cut', () => {
		const page = [
			'Big banner text '.repeat(20),
			'[1]<a>Home />',
			'Long description '.repeat(30),
			'[2]<button>Add to cart />',
			'\t*[3]<button>Buy now />',
		].join('\n')
		const out = trimPageContent(page, 200)
		expect(out).toContain('[1]<a>Home />')
		expect(out).toContain('[2]<button>Add to cart />')
		expect(out).toContain('*[3]<button>Buy now />')
		expect(out).not.toContain('Long description')
		expect(out).toMatch(/did not fit; scroll down/)
		expect(trimPageContent('short', 200)).toBe('short')
	})

	it('reads the loaded context length from LM Studio', async () => {
		const fetchImpl = vi.fn(async (url: string) =>
			url.endsWith('/api/v0/models')
				? new Response(JSON.stringify({ data: [{ id: 'qwen2.5-7b-instruct', loaded_context_length: 8192 }] }))
				: new Response('{}', { status: 404 })
		) as unknown as typeof fetch
		const ctx = await resolveContextTokens(
			{ provider: 'lmstudio', modelName: 'qwen2.5-7b-instruct', baseUrl: 'http://localhost:1234/v1' } as any,
			fetchImpl
		)
		expect(ctx).toBe(8192)
		expect(await resolveContextTokens({ provider: 'openai', modelName: 'gpt-4o-mini' } as any, fetchImpl)).toBe(128_000)
	})

	it('re-sends an overflowing request with the page halved', async () => {
		const page = Array.from({ length: 200 }, (_, i) => `[${i}]<button>Item ${i} />`).join('\n')
		const bodies: string[] = []
		const base = vi.fn(async (_url: string, init?: RequestInit) => {
			bodies.push(String(init?.body))
			return bodies.length === 1
				? new Response(JSON.stringify({ error: LM_STUDIO_OVERFLOW }), { status: 400 })
				: new Response('{"choices":[]}', { status: 200 })
		}) as unknown as typeof fetch
		const onShrink = vi.fn()
		const wrapped = createOverflowRetryFetch(base, onShrink)
		const body = JSON.stringify({
			messages: [
				{ role: 'system', content: 'sys' },
				{ role: 'user', content: `<agent_state/>\n<browser_state>\n${page}\n</browser_state>\n\n` },
			],
		})
		const res = await wrapped('http://x/v1/chat/completions', { method: 'POST', body })
		expect(res.status).toBe(200)
		expect(bodies).toHaveLength(2)
		expect(bodies[1].length).toBeLessThan(bodies[0].length * 0.7)
		expect(onShrink).toHaveBeenCalledWith(expect.any(Number))
		expect(JSON.parse(bodies[1]).messages[1].content).toContain('<browser_state>')
	})
})
