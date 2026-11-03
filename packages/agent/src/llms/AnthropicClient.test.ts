import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as z from 'zod/v4'

import { AnthropicClient, toChatCompletionShape } from './AnthropicClient'
import { InvokeError, InvokeErrorTypes } from './errors'
import { parseLLMConfig } from './index'
import type { LLMConfig, Message, Tool } from './types'

// ---------- Fixtures ----------

function makeClient(overrides: Partial<LLMConfig> = {}) {
	const fetchMock = vi.fn<typeof fetch>()
	const config = parseLLMConfig({
		baseURL: 'https://api.anthropic.test/v1',
		model: 'claude-test',
		apiKey: 'sk-ant-test',
		protocol: 'anthropic-messages',
		customFetch: fetchMock,
		...overrides,
	})
	const client = new AnthropicClient(config)
	return { client, fetchMock }
}

function makeTool(): Tool<{ name: string }, string> {
	return {
		description: 'greet',
		inputSchema: z.object({ name: z.string() }),
		execute: vi.fn(async (args) => `hello ${args.name}`),
	}
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' },
	})
}

function messagesResponse(args: unknown, stopReason = 'tool_use') {
	return {
		id: 'msg_1',
		model: 'claude-test',
		stop_reason: stopReason,
		content: [{ type: 'tool_use', id: 'toolu_1', name: 'greet', input: args }],
		usage: { input_tokens: 12, output_tokens: 7 },
	}
}

function getSentBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
	const init = fetchMock.mock.calls[0][1] as RequestInit
	return JSON.parse(init.body as string)
}

const signal = new AbortController().signal
const systemMessage: Message = { role: 'system', content: 'you are helpful' }
const userMessage: Message = { role: 'user', content: 'say hi' }

// ---------- Request construction ----------

describe('AnthropicClient.invoke — request construction', () => {
	let setup: ReturnType<typeof makeClient>
	const tools = { greet: makeTool() }

	beforeEach(() => {
		setup = makeClient()
		setup.fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'world' })))
	})

	it('POSTs to {baseURL}/messages', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		expect(setup.fetchMock.mock.calls[0][0]).toBe('https://api.anthropic.test/v1/messages')
	})

	it('authenticates with x-api-key rather than a Bearer token', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		const init = setup.fetchMock.mock.calls[0][1]!
		const headers = init.headers as Record<string, string>
		expect(headers['x-api-key']).toBe('sk-ant-test')
		expect(headers.Authorization).toBeUndefined()
		expect(headers['anthropic-version']).toBe('2023-06-01')
	})

	it('sets the browser-access header required for calling from an extension', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		const init = setup.fetchMock.mock.calls[0][1]!
		expect((init.headers as Record<string, string>)['anthropic-dangerous-direct-browser-access'])
			.toBe('true')
	})

	it('lifts system messages out of the conversation into the top-level system param', async () => {
		await setup.client.invoke([systemMessage, userMessage], tools, signal)
		const body = getSentBody(setup.fetchMock)
		expect(body.system).toBe('you are helpful')
		expect(body.messages).toEqual([{ role: 'user', content: 'say hi' }])
	})

	it('omits the system param entirely when there is no system message', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		expect(getSentBody(setup.fetchMock).system).toBeUndefined()
	})

	it('declares tools with input_schema, not OpenAI function parameters', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		const [tool] = getSentBody(setup.fetchMock).tools as any[]
		expect(tool.name).toBe('greet')
		expect(tool.description).toBe('greet')
		expect(tool.input_schema).toMatchObject({ type: 'object' })
		expect(tool.parameters).toBeUndefined()
		expect(tool.function).toBeUndefined()
	})

	it('uses a forced named tool_choice by default', async () => {
		await setup.client.invoke([userMessage], tools, signal, { toolChoiceName: 'greet' })
		expect(getSentBody(setup.fetchMock).tool_choice).toEqual({ type: 'tool', name: 'greet' })
	})

	it('falls back to "any" when disableNamedToolChoice is set', async () => {
		const { client, fetchMock } = makeClient({ disableNamedToolChoice: true })
		fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'x' })))
		await client.invoke([userMessage], tools, signal, { toolChoiceName: 'greet' })
		expect(getSentBody(fetchMock).tool_choice).toEqual({ type: 'any' })
	})

	it('always sends max_tokens, which this API requires', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		expect(getSentBody(setup.fetchMock).max_tokens).toBe(4096)
	})

	it('honors an explicit maxTokens', async () => {
		const { client, fetchMock } = makeClient({ maxTokens: 8192 })
		fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'x' })))
		await client.invoke([userMessage], tools, signal)
		expect(getSentBody(fetchMock).max_tokens).toBe(8192)
	})

	it('never sends OpenAI-only fields', async () => {
		await setup.client.invoke([userMessage], tools, signal)
		const body = getSentBody(setup.fetchMock)
		expect(body.parallel_tool_calls).toBeUndefined()
		expect(body.temperature).toBeUndefined()
	})

	it('drops leading assistant turns so the conversation opens with a user turn', async () => {
		await setup.client.invoke(
			[{ role: 'assistant', content: 'earlier' }, userMessage],
			tools,
			signal
		)
		const body = getSentBody(setup.fetchMock)
		expect((body.messages as any[])[0].role).toBe('user')
	})

	it('converts tool messages into tool_result blocks in a user turn', async () => {
		await setup.client.invoke(
			[
				{ role: 'user', content: 'go' },
				{
					role: 'assistant',
					content: '',
					tool_calls: [
						{ id: 'call_1', type: 'function', function: { name: 'greet', arguments: '{"name":"a"}' } },
					],
				},
				{ role: 'tool', tool_call_id: 'call_1', content: 'hello a' },
			],
			tools,
			signal
		)
		const body = getSentBody(setup.fetchMock)
		const messages = body.messages as any[]
		expect(messages[1].content[0]).toMatchObject({ type: 'tool_use', id: 'call_1', name: 'greet' })
		expect(messages[2].role).toBe('user')
		expect(messages[2].content[0]).toMatchObject({
			type: 'tool_result',
			tool_use_id: 'call_1',
			content: 'hello a',
		})
	})
})

// ---------- Success path ----------

describe('AnthropicClient.invoke — success', () => {
	it('runs the tool_use block and returns a normalized result', async () => {
		const { client, fetchMock } = makeClient()
		const tool = makeTool()
		fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'Alice' })))

		const result = await client.invoke([userMessage], { greet: tool }, signal)

		expect(result.toolCall).toEqual({ name: 'greet', args: { name: 'Alice' } })
		expect(result.toolResult).toBe('hello Alice')
		expect(tool.execute).toHaveBeenCalledWith({ name: 'Alice' })
	})

	it('maps input_tokens/output_tokens onto the shared usage shape', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'x' })))

		const result = await client.invoke([userMessage], { greet: makeTool() }, signal)

		expect(result.usage.promptTokens).toBe(12)
		expect(result.usage.completionTokens).toBe(7)
		expect(result.usage.totalTokens).toBe(19)
	})

	it('reports cached prompt tokens when present', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(
			jsonResponse({
				...messagesResponse({ name: 'x' }),
				usage: { input_tokens: 20, output_tokens: 4, cache_read_input_tokens: 16 },
			})
		)
		const result = await client.invoke([userMessage], { greet: makeTool() }, signal)
		expect(result.usage.cachedTokens).toBe(16)
	})

	it('keeps the native payload available for debugging', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(jsonResponse(messagesResponse({ name: 'x' })))
		const result = await client.invoke([userMessage], { greet: makeTool() }, signal)
		expect((result.rawResponse as any).anthropic_response.id).toBe('msg_1')
	})
})

// ---------- HTTP errors ----------

describe('AnthropicClient.invoke — HTTP errors', () => {
	const tools = { greet: makeTool() }

	it.each([
		[401, InvokeErrorTypes.AUTH_ERROR],
		[403, InvokeErrorTypes.AUTH_ERROR],
		[429, InvokeErrorTypes.RATE_LIMIT],
		[500, InvokeErrorTypes.SERVER_ERROR],
		[418, InvokeErrorTypes.BAD_REQUEST], // DPH: 4xx are not retried
	])('maps status %i to %s', async (status, type) => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(jsonResponse({ error: { message: 'nope' } }, status))
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			name: 'InvokeError',
			type,
		})
	})

	it('wraps non-abort network failures as NETWORK_ERROR', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockRejectedValue(new TypeError('ECONNREFUSED'))
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.NETWORK_ERROR,
		})
	})
})

// ---------- stop_reason mapping ----------

describe('AnthropicClient.invoke — stop_reason mapping', () => {
	const tools = { greet: makeTool() }

	it('surfaces max_tokens as CONTEXT_LENGTH', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(
			jsonResponse({
				id: 'msg_1',
				stop_reason: 'max_tokens',
				content: [{ type: 'text', text: 'partial…' }],
				usage: { input_tokens: 1, output_tokens: 1 },
			})
		)
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.CONTEXT_LENGTH,
		})
	})

	it('surfaces refusal as CONTENT_FILTER', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(
			jsonResponse({
				id: 'msg_1',
				stop_reason: 'refusal',
				content: [{ type: 'text', text: '' }],
				usage: { input_tokens: 1, output_tokens: 1 },
			})
		)
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.CONTENT_FILTER,
		})
	})

	it('raises NO_TOOL_CALL when the model ends its turn without calling a tool', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(
			jsonResponse({
				id: 'msg_1',
				stop_reason: 'end_turn',
				content: [{ type: 'text', text: 'I will not call a tool.' }],
				usage: { input_tokens: 1, output_tokens: 1 },
			})
		)
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.NO_TOOL_CALL,
		})
	})

	it('surfaces an unrecognized stop_reason as INVALID_SCHEMA', async () => {
		const { client, fetchMock } = makeClient()
		fetchMock.mockResolvedValue(
			jsonResponse({
				id: 'msg_1',
				stop_reason: 'brand_new_reason',
				content: [{ type: 'text', text: 'hi' }],
				usage: { input_tokens: 1, output_tokens: 1 },
			})
		)
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.INVALID_SCHEMA,
		})
	})

	it('rejects tool_use naming an unknown tool', async () => {
		const { client, fetchMock } = makeClient()
		// response names "mystery" but only "greet" is registered
		fetchMock.mockResolvedValue(
			jsonResponse({
				id: 'msg_1',
				stop_reason: 'tool_use',
				content: [{ type: 'tool_use', id: 't', name: 'mystery', input: {} }],
				usage: { input_tokens: 1, output_tokens: 1 },
			})
		)
		await expect(client.invoke([userMessage], tools, signal)).rejects.toMatchObject({
			type: InvokeErrorTypes.UNKNOWN,
			message: expect.stringContaining('mystery'),
		})
	})
})

// ---------- Abort handling ----------

describe('AnthropicClient.invoke — abort', () => {
	const tools = { greet: makeTool() }

	it('throws AbortError before calling fetch when already aborted', async () => {
		const { client, fetchMock } = makeClient()
		const controller = new AbortController()
		controller.abort()

		await expect(client.invoke([userMessage], tools, controller.signal)).rejects.toMatchObject({
			name: 'AbortError',
		})
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it('propagates AbortError from fetch without wrapping', async () => {
		const { client, fetchMock } = makeClient()
		const err = new Error('aborted')
		err.name = 'AbortError'
		fetchMock.mockRejectedValue(err)

		const thrown = await client.invoke([userMessage], tools, signal).catch((e) => e)
		expect(thrown).not.toBeInstanceOf(InvokeError)
		expect(thrown.name).toBe('AbortError')
	})

	it('propagates AbortError raised while reading the body', async () => {
		const { client, fetchMock } = makeClient()
		const err = new Error('aborted')
		err.name = 'AbortError'
		fetchMock.mockResolvedValue({
			ok: true,
			status: 200,
			statusText: 'OK',
			json: () => Promise.reject(err),
		} as unknown as Response)

		const thrown = await client.invoke([userMessage], tools, signal).catch((e) => e)
		expect(thrown).not.toBeInstanceOf(InvokeError)
		expect(thrown.name).toBe('AbortError')
	})
})

// ---------- Response shape conversion (unit) ----------

describe('toChatCompletionShape', () => {
	it('converts tool_use blocks into OpenAI tool_calls with JSON arguments', () => {
		const out = toChatCompletionShape(messagesResponse({ name: 'Ada' }))
		expect(out.choices[0].finish_reason).toBe('tool_calls')
		expect(out.choices[0].message.tool_calls).toEqual([
			{
				id: 'toolu_1',
				type: 'function',
				function: { name: 'greet', arguments: '{"name":"Ada"}' },
			},
		])
	})

	it('joins text blocks into message content', () => {
		const out = toChatCompletionShape({
			stop_reason: 'tool_use',
			content: [
				{ type: 'text', text: 'thinking…' },
				{ type: 'tool_use', id: 't1', name: 'greet', input: { name: 'x' } },
			],
			usage: { input_tokens: 1, output_tokens: 1 },
		})
		expect(out.choices[0].message.content).toBe('thinking…')
	})

	it('tolerates a missing or malformed content array', () => {
		expect(toChatCompletionShape({ usage: {} }).choices[0].message.tool_calls).toBeUndefined()
		expect(toChatCompletionShape({ content: 'oops', usage: {} }).choices[0].message.content)
			.toBeNull()
	})

	it('infers tool_calls when stop_reason is absent but a tool_use block is present', () => {
		const out = toChatCompletionShape({
			stop_reason: null,
			content: [{ type: 'tool_use', id: 't', name: 'greet', input: {} }],
			usage: {},
		})
		expect(out.choices[0].finish_reason).toBe('tool_calls')
	})

	it('defaults usage counters to zero when the API omits them', () => {
		const out = toChatCompletionShape({ content: [] })
		expect(out.usage).toMatchObject({
			prompt_tokens: 0,
			completion_tokens: 0,
			total_tokens: 0,
		})
	})
})