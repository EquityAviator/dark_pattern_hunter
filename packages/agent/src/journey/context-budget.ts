/**
 * Prompt budget for the navigator — Dark Pattern Hunter.
 *
 * The agent sends the whole simplified page each step. Large shop pages
 * (Daraz home: 100+ indexed elements plus long text) overflow small local
 * context windows (LM Studio loads models with 4K–8K by default), which the
 * server answers with HTTP 400. So:
 *   - the page text is trimmed to a budget derived from the model's context
 *     window, keeping interactive (indexed) lines before plain text;
 *   - if the server still reports an overflow, the request is re-sent once
 *     or twice with the page halved (`createOverflowRetryFetch`).
 */
import type { DPHModelConfig } from '@darkpatternhunter/configuration'

import { isContextOverflow } from '../llms/chatCompletion'

/** Rough characters per token: prose prompt text, and page markup / tool JSON. */
const PROSE_CHARS_PER_TOKEN = 3.2
const CHARS_PER_TOKEN = 3
/** Per kept history step (evaluation + memory + next goal + action result). */
const HISTORY_STEP_TOKENS = 110
/** The AgentOutput tool call the model writes back. */
const REPLY_TOKENS = 600
const SAFETY_TOKENS = 300
const MIN_PAGE_CHARS = 1200
const MAX_PAGE_CHARS = 40_000
const DEFAULT_CLOUD_CONTEXT = 128_000

/** Context windows at or below this use the compact prompt, tools and history. */
export const COMPACT_CONTEXT_TOKENS = 12_000

/** Approximate JSON-schema size of the navigator's tools (measured, see tests). */
export const TOOL_SCHEMA_CHARS = { full: 5700, compact: 3900 } as const
/** <agent_state>, step info, tab header / footer around the page. */
const FRAME_CHARS = 600

export interface PromptBudget {
	/** Characters of page content per step. */
	pageChars: number
	/** History steps kept in the prompt. */
	historySteps: number
	compact: boolean
	/** Tokens kept free for the model's reasoning before it answers (0: not a reasoning model). */
	thinkingTokens: number
}

/**
 * Local reasoning models (they think before the tool call). Thinking stays
 * on — it is what makes a small model navigate well — so the prompt plan
 * keeps room for it.
 */
export function isReasoningModel(modelName: string): boolean {
	return /qwen3|qwq|deepseek-r1|[-_]r1\b|think|reason|magistral|gpt-oss|phi-4-(mini-)?reasoning|exaone-deep|glm-4\.[5-9]/i.test(
		modelName
	)
}

/** Share of the window reserved for reasoning on small contexts (capped). */
const THINKING_SHARE = 0.15
const MAX_THINKING_TOKENS = 2000

const INDEXED_LINE = /^\s*\*?\[\d+\]/

/**
 * Characters of page content that fit a context window of `contextTokens`,
 * given the size of everything else in the prompt (`fixedChars`: system
 * prompt + instructions + task + tool schemas) and the kept history.
 */
export function pageCharBudget(
	contextTokens: number,
	fixedChars = 19_500,
	historySteps = 12,
	thinkingTokens = 0
): number {
	const fixedTokens = Math.ceil((fixedChars + FRAME_CHARS) / PROSE_CHARS_PER_TOKEN)
	const free =
		contextTokens - fixedTokens - historySteps * HISTORY_STEP_TOKENS - REPLY_TOKENS - SAFETY_TOKENS - thinkingTokens
	return Math.max(MIN_PAGE_CHARS, Math.min(MAX_PAGE_CHARS, Math.round(free * CHARS_PER_TOKEN)))
}

/**
 * Prompt plan for a model: compact mode for small local windows (6K–12K
 * tokens — e.g. LM Studio on a 6–8 GB GPU), full prompt otherwise.
 */
export function planPromptBudget(
	contextTokens: number,
	sizes: { fullFixedChars: number; compactFixedChars: number },
	options: { thinking?: boolean } = {}
): PromptBudget {
	const compact = contextTokens <= COMPACT_CONTEXT_TOKENS
	const historySteps = compact ? 3 : 12
	const fixed = compact ? sizes.compactFixedChars : sizes.fullFixedChars
	const thinkingTokens = options.thinking
		? Math.min(MAX_THINKING_TOKENS, Math.round(contextTokens * THINKING_SHARE))
		: 0
	return {
		compact,
		historySteps,
		thinkingTokens,
		pageChars: pageCharBudget(contextTokens, fixed, historySteps, thinkingTokens),
	}
}

/**
 * Trim simplified page content to `maxChars`, keeping document order.
 * Indexed (clickable) lines win over plain text: the agent can only act on
 * those, while text it misses is reachable by scrolling.
 */
export function trimPageContent(content: string, maxChars: number): string {
	if (content.length <= maxChars) return content
	const lines = content.split('\n')
	const note = '\n[... more of this view did not fit; scroll down half a page to see the rest ...]'
	const budget = Math.max(0, maxChars - note.length)

	const indexedChars = lines.reduce((n, l) => (INDEXED_LINE.test(l) ? n + l.length + 1 : n), 0)
	let textBudget = Math.max(0, budget - indexedChars)
	let used = 0
	const kept: string[] = []
	for (const line of lines) {
		const cost = line.length + 1
		if (INDEXED_LINE.test(line)) {
			if (used + cost > budget) break
			kept.push(line)
			used += cost
		} else if (textBudget >= cost && used + cost <= budget) {
			kept.push(line)
			used += cost
			textBudget -= cost
		}
	}
	return kept.join('\n') + note
}

const LOCAL_PROVIDERS = new Set(['lmstudio', 'ui-tars', 'vllm'])

/**
 * Context window of the configured model, in tokens.
 * LM Studio reports the loaded context on `/api/v0/models`; vLLM reports
 * `max_model_len` on `/v1/models`. Cloud models default to 128K.
 */
export async function resolveContextTokens(
	model: DPHModelConfig,
	fetchImpl: typeof fetch = fetch
): Promise<number> {
	if (!LOCAL_PROVIDERS.has(model.provider)) return DEFAULT_CLOUD_CONTEXT
	const root = (model.baseUrl || '').replace(/\/+$/, '').replace(/\/v\d+$/, '')
	const tryJson = async (url: string): Promise<any> => {
		try {
			const res = await fetchImpl(url, { signal: AbortSignal.timeout(3000) })
			return res.ok ? await res.json() : undefined
		} catch {
			return undefined
		}
	}
	const pick = (list: any[]): any =>
		list.find((m) => m?.id === model.modelName) ?? list.find((m) => m?.state === 'loaded') ?? list[0]

	const lm = await tryJson(`${root}/api/v0/models`)
	if (Array.isArray(lm?.data) && lm.data.length) {
		const m = pick(lm.data)
		const ctx = Number(m?.loaded_context_length ?? m?.max_context_length)
		if (ctx > 0) return ctx
	}
	const oai = await tryJson(`${root}/v1/models`)
	if (Array.isArray(oai?.data) && oai.data.length) {
		const ctx = Number(pick(oai.data)?.max_model_len)
		if (ctx > 0) return ctx
	}
	// Unknown local server: assume LM Studio's common default.
	return 8192
}

const BROWSER_STATE = /(<browser_state>\n)([\s\S]*?)(\n<\/browser_state>)/

/**
 * True when a chat-completion reply has no tool call because the model's
 * reasoning used up the room (cut off at the context end, or reasoning only).
 */
export function isThinkingExhausted(data: any): boolean {
	const choice = data?.choices?.[0]
	if (!choice || choice.message?.tool_calls?.length) return false
	const reasoning = choice.message?.reasoning_content ?? choice.message?.reasoning ?? ''
	const content = typeof choice.message?.content === 'string' ? choice.message.content : ''
	return choice.finish_reason === 'length' || (!!String(reasoning).trim() && !content.includes('{'))
}

/**
 * Wrap `fetch` for small local windows:
 *   - a context-overflow 400 is re-sent with the page halved (`onShrink`
 *     lets the caller lower its budget for the following steps);
 *   - with `noThink`, a reply whose reasoning used up the room is re-sent
 *     once for THIS step with thinking off — thinking stays on for every
 *     other step (`onNoThink` counts these fallbacks).
 */
export function createOverflowRetryFetch(
	baseFetch: typeof fetch,
	onShrink: (newPageChars: number) => void,
	maxShrinks = 2,
	options: { noThink?: (body: Record<string, unknown>) => Record<string, unknown>; onNoThink?: () => void } = {}
): typeof fetch {
	return async (input, init) => {
		let response = await baseFetch(input, init)
		let body = typeof init?.body === 'string' ? init.body : undefined
		for (let i = 0; i < maxShrinks && body && response.status === 400; i++) {
			const text = await response.clone().text().catch(() => '')
			if (!isContextOverflow(text)) break
			const shrunk = shrinkBrowserState(body)
			if (!shrunk) break
			onShrink(shrunk.pageChars)
			body = shrunk.body
			response = await baseFetch(input, { ...init, body })
		}
		if (options.noThink && body && response.ok) {
			const data = await response
				.clone()
				.json()
				.catch(() => undefined)
			if (isThinkingExhausted(data)) {
				try {
					const fallback = JSON.stringify(options.noThink(JSON.parse(body)))
					options.onNoThink?.()
					response = await baseFetch(input, { ...init, body: fallback })
				} catch {
					// unparsable body: keep the original response
				}
			}
		}
		return response
	}
}

function shrinkBrowserState(body: string): { body: string; pageChars: number } | null {
	let parsed: any
	try {
		parsed = JSON.parse(body)
	} catch {
		return null
	}
	const messages: any[] = parsed?.messages ?? []
	for (let m = messages.length - 1; m >= 0; m--) {
		const msg = messages[m]
		if (msg?.role !== 'user') continue
		const parts: { get: () => string; set: (s: string) => void }[] =
			typeof msg.content === 'string'
				? [{ get: () => msg.content, set: (s) => (msg.content = s) }]
				: Array.isArray(msg.content)
					? msg.content
							.filter((p: any) => typeof p?.text === 'string')
							.map((p: any) => ({ get: () => p.text, set: (s: string) => (p.text = s) }))
					: []
		for (const part of parts) {
			const match = BROWSER_STATE.exec(part.get())
			if (!match) continue
			const page = match[2]
			const pageChars = Math.max(MIN_PAGE_CHARS / 2, Math.floor(page.length / 2))
			if (page.length <= pageChars) return null
			part.set(part.get().replace(BROWSER_STATE, `$1${trimPageContent(page, pageChars).replace(/\$/g, '$$$$')}$3`))
			return { body: JSON.stringify(parsed), pageChars }
		}
	}
	return null
}
