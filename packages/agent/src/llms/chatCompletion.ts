/**
 * OpenAI Chat Completions response pipeline.
 *
 * Both protocol clients funnel through here. `AnthropicClient` converts its
 * native Messages response into the OpenAI chat-completion shape first, so
 * everything below — finish_reason handling, response normalization, argument
 * validation and tool dispatch — is shared verbatim.
 */
import * as z from 'zod/v4'

import { InvokeError, InvokeErrorTypes } from './errors'
import type { InvokeOptions, InvokeResult, Tool } from './types'

/**
 * Map an HTTP failure onto a typed InvokeError.
 *
 * AbortErrors raised while reading the body are rethrown untouched so that
 * cancellation is never misreported as a protocol failure.
 */
export async function assertResponseOk(response: Response): Promise<void> {
	if (response.ok) return

	let errorData: any
	try {
		errorData = await response.json()
	} catch (error) {
		if ((error as any)?.name === 'AbortError') throw error
	}

	const errorMessage = errorData?.error?.message || response.statusText

	if (response.status === 401 || response.status === 403) {
		throw new InvokeError(
			InvokeErrorTypes.AUTH_ERROR,
			`Authentication failed: ${errorMessage}`,
			errorData
		)
	}
	if (response.status === 429) {
		throw new InvokeError(
			InvokeErrorTypes.RATE_LIMIT,
			`Rate limit exceeded: ${errorMessage}`,
			errorData
		)
	}
	if (response.status >= 500) {
		throw new InvokeError(
			InvokeErrorTypes.SERVER_ERROR,
			`Server error: ${errorMessage}`,
			errorData
		)
	}
	throw new InvokeError(
		InvokeErrorTypes.UNKNOWN,
		`HTTP ${response.status}: ${errorMessage}`,
		errorData
	)
}

/**
 * Read a response body as JSON, preserving AbortError semantics.
 */
export async function readJson(response: Response): Promise<any> {
	try {
		return await response.json()
	} catch (error) {
		if ((error as any)?.name === 'AbortError') throw error
		throw new InvokeError(
			InvokeErrorTypes.INVALID_RESPONSE,
			'Response body is not valid JSON',
			error
		)
	}
}

/**
 * Validate an OpenAI-shaped chat-completion response, normalize it, run the
 * single requested tool, and return the invocation result.
 */
export async function processChatCompletion(
	data: any,
	tools: Record<string, Tool>,
	options: InvokeOptions | undefined,
	requestBody: Record<string, unknown>
): Promise<InvokeResult> {
	const choice = data.choices?.[0]
	if (!choice) {
		throw new InvokeError(InvokeErrorTypes.INVALID_SCHEMA, 'No choices in response', data)
	}

	// Check finish_reason
	switch (choice.finish_reason) {
		case 'tool_calls':
		case 'function_call': // gemini
		case 'stop': // some models use this even with tool calls
			break
		case 'length':
			throw new InvokeError(
				InvokeErrorTypes.CONTEXT_LENGTH,
				'Response truncated: max tokens reached',
				undefined,
				data
			)
		case 'content_filter':
			throw new InvokeError(
				InvokeErrorTypes.CONTENT_FILTER,
				'Content filtered by safety system',
				undefined,
				data
			)
		default:
			throw new InvokeError(
				InvokeErrorTypes.INVALID_SCHEMA,
				`Unexpected finish_reason: ${choice.finish_reason}`,
				undefined,
				data
			)
	}

	// Apply normalizeResponse if provided (for fixing format issues automatically)
	const normalizedData = options?.normalizeResponse ? options.normalizeResponse(data) : data
	const normalizedChoice = (normalizedData as any).choices?.[0]

	// Get tool name from response
	const toolCallName = normalizedChoice?.message?.tool_calls?.[0]?.function?.name
	if (!toolCallName) {
		throw new InvokeError(
			InvokeErrorTypes.NO_TOOL_CALL,
			'No tool call found in response',
			undefined,
			data
		)
	}

	const tool = tools[toolCallName]
	if (!tool) {
		throw new InvokeError(
			InvokeErrorTypes.UNKNOWN,
			`Tool "${toolCallName}" not found in tools`,
			undefined,
			data
		)
	}

	// Extract and parse tool arguments
	const argString = normalizedChoice.message?.tool_calls?.[0]?.function?.arguments
	if (!argString) {
		throw new InvokeError(
			InvokeErrorTypes.INVALID_TOOL_ARGS,
			'No tool call arguments found',
			undefined,
			data
		)
	}

	let parsedArgs: unknown
	try {
		parsedArgs = JSON.parse(argString)
	} catch (error) {
		throw new InvokeError(
			InvokeErrorTypes.INVALID_TOOL_ARGS,
			'Failed to parse tool arguments as JSON',
			error,
			data
		)
	}

	// Validate with schema
	const validation = tool.inputSchema.safeParse(parsedArgs)
	if (!validation.success) {
		console.error(z.prettifyError(validation.error))
		throw new InvokeError(
			InvokeErrorTypes.INVALID_TOOL_ARGS,
			'Tool arguments validation failed',
			validation.error,
			data
		)
	}
	const toolInput = validation.data

	// Execute tool
	let toolResult: unknown
	try {
		toolResult = await tool.execute(toolInput)
	} catch (error: unknown) {
		if ((error as any)?.name === 'AbortError') throw error
		throw new InvokeError(
			InvokeErrorTypes.TOOL_EXECUTION_ERROR,
			`Tool execution failed: ${(error as Error)?.message}`,
			error,
			data
		)
	}

	// Return result
	return {
		toolCall: {
			name: toolCallName,
			args: toolInput,
		},
		toolResult,
		usage: {
			promptTokens: data.usage?.prompt_tokens ?? 0,
			completionTokens: data.usage?.completion_tokens ?? 0,
			totalTokens: data.usage?.total_tokens ?? 0,
			cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens,
			reasoningTokens: data.usage?.completion_tokens_details?.reasoning_tokens,
		},
		rawResponse: data,
		rawRequest: requestBody,
	}
}

/**
 * Apply the caller's `transformRequestBody` hook, wrapping throws as CONFIG_ERROR.
 */
export function applyTransform(
	requestBody: Record<string, unknown>,
	transform: NonNullable<ResolvedTransform>
): Record<string, unknown> {
	let transformedBody: Record<string, unknown> | undefined
	try {
		transformedBody = transform(requestBody)
	} catch (error) {
		throw new InvokeError(
			InvokeErrorTypes.CONFIG_ERROR,
			`transformRequestBody failed: ${(error as Error).message}`,
			error
		)
	}
	return transformedBody ?? requestBody
}

type ResolvedTransform = (
	requestBody: Record<string, unknown>
) => Record<string, unknown> | undefined