/**
 * Anthropic Client implementation
 *
 * Talks to the native Anthropic Messages API (`POST {baseURL}/messages`), which
 * is not OpenAI-compatible: `system` is a top-level parameter, tools declare
 * `input_schema` instead of `parameters`, forced tool use is
 * `tool_choice: {type:'tool', name}`, and results come back as typed content
 * blocks rather than an OpenAI `tool_calls` array.
 *
 * The response is converted into the OpenAI chat-completion shape so the shared
 * pipeline in `chatCompletion.ts` (finish_reason handling, normalization,
 * argument validation, tool dispatch) applies unchanged.
 */
import { InvokeError, InvokeErrorTypes } from './errors'
import {
	applyTransform,
	assertResponseOk,
	processChatCompletion,
	readJson,
} from './chatCompletion'
import type {
	InvokeOptions,
	InvokeResult,
	LLMClient,
	Message,
	ResolvedLLMConfig,
	Tool,
} from './types'
import { toRequestJson, zodToAnthropicTool } from './utils'

const ANTHROPIC_VERSION = '2023-06-01'

/** Content block shapes used by the Messages API. */
type AnthropicContentBlock =
	| { type: 'text'; text: string }
	| { type: 'tool_use'; id: string; name: string; input: unknown }
	| { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }

export class AnthropicClient implements LLMClient {
	config: ResolvedLLMConfig
	private fetch: typeof globalThis.fetch

	constructor(config: ResolvedLLMConfig) {
		this.config = config
		this.fetch = config.customFetch
	}

	async invoke(
		messages: Message[],
		tools: Record<string, Tool>,
		abortSignal?: AbortSignal,
		options?: InvokeOptions
	): Promise<InvokeResult> {
		abortSignal?.throwIfAborted()

		// 1. Convert tools to Anthropic format

		const anthropicTools = Object.entries(tools).map(([name, t]) => zodToAnthropicTool(name, t))

		// 2. Split system messages out; Anthropic takes them as a top-level param

		const { system, chatMessages } = splitSystemMessages(messages)

		// 3. Build request body

		// `{type:'tool'}` forces one specific tool (OpenAI's named tool_choice).
		// `{type:'any'}` is Anthropic's equivalent of `required`.
		let toolChoice: unknown = { type: 'any' }
		if (options?.toolChoiceName && !this.config.disableNamedToolChoice) {
			toolChoice = { type: 'tool', name: options.toolChoiceName }
		}

		const requestBody: Record<string, unknown> = {
			model: this.config.model,
			// Required by this API. Page Agent emits a small structured action per
			// step, so this is generous; large custom prompts may need more.
			max_tokens: this.config.maxTokens,
			messages: chatMessages,
			tools: anthropicTools,
			tool_choice: toolChoice,
		}
		if (system) {
			requestBody.system = system
		}
		if (this.config.temperature !== undefined) {
			requestBody.temperature = this.config.temperature
		}

		const finalRequestBody = applyTransform(requestBody, this.config.transformRequestBody)

		// 4. Call API

		let response: Response
		try {
			response = await this.fetch(`${this.config.baseURL}/messages`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					...(this.config.apiKey && { 'x-api-key': this.config.apiKey }),
					'anthropic-version': ANTHROPIC_VERSION,
					// Required for calling this API straight from a browser/extension
					// context; without it the browser blocks the response as a
					// cross-origin request.
					'anthropic-dangerous-direct-browser-access': 'true',
				},
				body: toRequestJson(finalRequestBody),
				signal: abortSignal,
			})
		} catch (error: unknown) {
			if ((error as any)?.name === 'AbortError') throw error
			console.error(error)
			throw new InvokeError(InvokeErrorTypes.NETWORK_ERROR, 'Network request failed', error)
		}

		// 5. Handle HTTP errors

		await assertResponseOk(response)

		// 6. Convert native response into the OpenAI shape, then run the shared pipeline

		const data = await readJson(response)

		return await processChatCompletion(
			toChatCompletionShape(data),
			tools,
			options,
			finalRequestBody
		)
	}
}

/**
 * Extract `system` messages into a single prompt string.
 *
 * PageAgentCore sends exactly one system message followed by one user message,
 * but this stays generic so hand-built message arrays keep working.
 */
function splitSystemMessages(messages: Message[]): {
	system: string | undefined
	chatMessages: { role: 'user' | 'assistant'; content: string | AnthropicContentBlock[] }[]
} {
	const systemParts: string[] = []
	const chatMessages: {
		role: 'user' | 'assistant'
		content: string | AnthropicContentBlock[]
	}[] = []

	for (const message of messages) {
		if (message.role === 'system') {
			if (message.content) systemParts.push(message.content)
			continue
		}

		if (message.role === 'tool') {
			// OpenAI carries tool results as a separate `tool` message; Anthropic
			// carries them as a `tool_result` block inside a user turn.
			const block: AnthropicContentBlock = {
				type: 'tool_result',
				tool_use_id: message.tool_call_id ?? '',
				content: message.content ?? '',
			}
			const last = chatMessages[chatMessages.length - 1]
			if (last && last.role === 'user' && Array.isArray(last.content)) {
				last.content.push(block)
			} else {
				chatMessages.push({ role: 'user', content: [block] })
			}
			continue
		}

		if (message.role === 'assistant') {
			const blocks: AnthropicContentBlock[] = []
			if (message.content) blocks.push({ type: 'text', text: message.content })
			for (const call of message.tool_calls ?? []) {
				blocks.push({
					type: 'tool_use',
					id: call.id,
					name: call.function.name,
					input: safeJsonParse(call.function.arguments),
				})
			}
			// Anthropic rejects an assistant turn with no content at all.
			chatMessages.push({
				role: 'assistant',
				content: blocks.length ? blocks : ' ',
			})
			continue
		}

		chatMessages.push({ role: 'user', content: message.content ?? '' })
	}

	// The API requires the conversation to open with a user turn.
	while (chatMessages.length && chatMessages[0].role !== 'user') {
		chatMessages.shift()
	}

	return {
		system: systemParts.length ? systemParts.join('\n\n') : undefined,
		chatMessages,
	}
}

/**
 * Convert an Anthropic Messages response into an OpenAI chat-completion response.
 */
export function toChatCompletionShape(data: any): any {
	const blocks: any[] = Array.isArray(data?.content) ? data.content : []

	const toolUseBlocks = blocks.filter((b) => b?.type === 'tool_use')
	const text = blocks
		.filter((b) => b?.type === 'text')
		.map((b) => b.text ?? '')
		.join('')

	const toolCalls = toolUseBlocks.map((block, index) => ({
		id: block.id ?? `toolu_${index}`,
		type: 'function',
		function: {
			name: block.name,
			arguments: JSON.stringify(block.input ?? {}),
		},
	}))

	const promptTokens = data?.usage?.input_tokens ?? 0
	const completionTokens = data?.usage?.output_tokens ?? 0
	const cachedTokens = data?.usage?.cache_read_input_tokens

	return {
		id: data?.id,
		object: 'chat.completion',
		choices: [
			{
				index: 0,
				finish_reason: mapStopReason(data?.stop_reason, toolCalls.length > 0),
				message: {
					role: 'assistant',
					content: text || null,
					...(toolCalls.length ? { tool_calls: toolCalls } : {}),
				},
			},
		],
		usage: {
			prompt_tokens: promptTokens,
			completion_tokens: completionTokens,
			total_tokens: promptTokens + completionTokens,
			prompt_tokens_details: cachedTokens ? { cached_tokens: cachedTokens } : undefined,
		},
		/** Keep the untouched native payload available for debugging. */
		anthropic_response: data,
	}
}

/**
 * Translate an Anthropic `stop_reason` into the OpenAI `finish_reason`
 * vocabulary, so the shared pipeline raises the right InvokeError.
 */
function mapStopReason(stopReason: unknown, hasToolCall: boolean): string {
	switch (stopReason) {
		case 'tool_use':
			return 'tool_calls'
		case 'max_tokens':
			return 'length'
		case 'refusal':
			return 'content_filter'
		case 'end_turn':
		case 'stop_sequence':
		case 'pause_turn':
			return 'stop'
		case null:
		case undefined:
			// Non-streaming responses can omit stop_reason on short turns.
			return hasToolCall ? 'tool_calls' : 'stop'
		default:
			return String(stopReason)
	}
}

function safeJsonParse(input: string): unknown {
	try {
		return JSON.parse(input)
	} catch {
		return {}
	}
}