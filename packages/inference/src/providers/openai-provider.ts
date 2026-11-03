/**
 * @darkpatternhunter/inference — OpenAI provider.
 *
 * Handles:
 *   - Native OpenAI API (provider='openai')
 *   - OpenAI-compatible endpoints: Qwen, Gemini (generativelanguage.googleapis.com),
 *     vLLM, and (via the openrouter-provider/azure-provider/lmstudio-provider/
 *     ui-tars-provider wrappers) OpenRouter, Azure, LM Studio, UI-TARS.
 *
 * Behaviorally equivalent: legacy `createChatClient()` branch where
 * `useAnthropicSdk === false` and `useAzureOpenai === false` — i.e. the
 * `new OpenAI({baseURL, apiKey, dangerouslyAllowBrowser: true})` path.
 *
 * The response format logic mirrors `getResponseFormat()`:
 *   - For gpt-4 family models: enforce `{type: 'json_object'}` (the legacy code
 *     enforced structured schemas for plan/locate/assert, but DPH detection
 *     only needs plain JSON output, so we use json_object mode uniformly).
 *   - For other models: undefined (let the provider default).
 */

import type { DPHModelConfig, VLMode } from '@darkpatternhunter/configuration';
import { ThinkingTruncatedError } from '../parsing/response-parser.js';
import OpenAI, { type ClientOptions } from 'openai';
import type {
  InferenceProvider,
  ProviderChatRequest,
  ProviderChatResponse,
  ProviderMessage,
} from './provider.js';

/**
 * Append Qwen's `/no_think` soft switch to the system prompt so thinking-capable
 * models (Qwen3 / Qwen3.5, DeepSeek-R1 distills, ...) can be forced to emit the
 * JSON answer directly. NOT wired in by default — reasoning models produce
 * better detections, and the parser + service handle thinking output
 * (strip / salvage / token escalation). Exported for callers that want to opt
 * out of thinking for speed. Harmless for non-Qwen models (it is just text).
 */
export function applyNoThink(
  messages: readonly ProviderMessage[],
): ProviderMessage[] {
  let applied = false;
  return messages.map((m) => {
    if (!applied && m.role === 'system' && typeof m.content === 'string') {
      applied = true;
      return { ...m, content: `${m.content}\n/no_think` };
    }
    return m;
  });
}

/**
 * Convert provider-agnostic messages to OpenAI SDK format.
 *
 * The shape is identical (the OpenAI ChatCompletionMessageParam is the de-facto
 * standard), but we copy to a fresh array to ensure immutability and to make
 * the conversion explicit.
 */
export function toOpenAIMessages(
  messages: readonly ProviderMessage[],
): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (typeof m.content === 'string') {
      return { role: m.role, content: m.content } as OpenAI.Chat.Completions.ChatCompletionMessageParam;
    }
    return {
      role: m.role,
      content: m.content.map((part) => {
        if (part.type === 'text') {
          return { type: 'text' as const, text: part.text };
        }
        return {
          type: 'image_url' as const,
          image_url: { url: part.image_url.url },
        };
      }),
    } as OpenAI.Chat.Completions.ChatCompletionMessageParam;
  });
}

/**
 * Determine the response_format for the OpenAI chat completion.
 *
 * Behaviorally equivalent to legacy `getResponseFormat()`:
 *   - GPT-4 family + EXTRACT_DATA intent → `{type: 'json_object'}`
 *   - gpt-4o-2024-05-13 (special case) → `{type: 'json_object'}`
 *   - Other models → undefined
 *
 * In DPH, all detection calls are conceptually "extract data" — we always
 * want JSON. So we return `{type: 'json_object'}` for GPT-4 family and
 * undefined for everything else (some local models don't support the
 * response_format field and would error).
 */
export function getOpenAIResponseFormat(
  modelName: string,
  vlMode: VLMode | undefined,
): OpenAI.Chat.Completions.ChatCompletionCreateParams['response_format'] | undefined {
  // GPT-4 family: enforce JSON.
  if (modelName.includes('gpt-4')) {
    return { type: 'json_object' };
  }
  // Most local / OpenAI-compatible models don't reliably support response_format.
  // Return undefined and let the prompt instruct the model to return JSON.
  // Qwen-VL mode is a known case where forcing response_format breaks the call.
  if (vlMode === 'qwen-vl' || vlMode === 'qwen3-vl') {
    return undefined;
  }
  return undefined;
}

/**
 * Build the OpenAI client options.
 */
export function buildOpenAIClientOptions(
  modelConfig: DPHModelConfig,
  defaultHeaders?: Record<string, string>,
): ClientOptions {
  let baseURL = modelConfig.baseUrl;
  // Defense in depth: local OpenAI-compatible servers (LM Studio / vLLM /
  // UI-TARS) serve the chat API under `/v1`. If a bare host:port slips
  // through, the request would hit `/chat/completions` and fail confusingly.
  if (baseURL && ['lmstudio', 'ui-tars', 'vllm'].includes(modelConfig.provider)) {
    const trimmed = baseURL.replace(/\/+$/, '');
    if (!/\/v\d+$/.test(trimmed)) {
      baseURL = `${trimmed}/v1`;
    }
  }
  // Some local providers (UI-TARS, vLLM, LM Studio) don't need an API key.
  // Pass a placeholder so the SDK doesn't throw.
  const apiKey = modelConfig.apiKey || 'not-needed';
  const extraConfig = (modelConfig.extraConfig ?? {}) as Record<string, unknown>;
  const extraHeaders = (extraConfig.headers as Record<string, string> | undefined) ?? {};

  return {
    baseURL,
    apiKey,
    dangerouslyAllowBrowser: true,
    defaultHeaders: {
      ...extraHeaders,
      ...(defaultHeaders ?? {}),
    },
  };
}

/**
 * Create the OpenAI provider for a given model config.
 */
export function createOpenAIProvider(modelConfig: DPHModelConfig): InferenceProvider {
  const client = new OpenAI(buildOpenAIClientOptions(modelConfig));

  return {
    name: modelConfig.provider,
    async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
      const cfg = request.modelConfig;
      const messages = toOpenAIMessages(request.noThink ? applyNoThink(request.messages) : request.messages);
      const responseFormat = getOpenAIResponseFormat(cfg.modelName, cfg.vlMode);

      // Qwen-VL specific config (legacy behavior).
      const qwenExtra =
        cfg.vlMode === 'qwen-vl' || cfg.vlMode === 'qwen3-vl'
          ? { vl_high_resolution_images: true }
          : {};

      const temperature = cfg.vlMode === 'vlm-ui-tars' ? 0.0 : cfg.temperature;
      const maxTokens = cfg.maxTokens;

      const start = Date.now();
      const result = await client.chat.completions.create({
        model: cfg.modelName,
        messages,
        ...(responseFormat ? { response_format: responseFormat } : {}),
        temperature,
        max_tokens: maxTokens,
        ...qwenExtra,
        // Thinking switches understood by llama.cpp / LM Studio / vLLM chat templates;
        // servers that do not know them ignore them.
        ...(request.noThink ? { enable_thinking: false, chat_template_kwargs: { enable_thinking: false } } : {}),
      } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);

      const latencyMs = Date.now() - start;
      const choice = result.choices?.[0];
      // Reasoning models (Qwen3 thinking, DeepSeek-R1, ...) expose the chain
      // of thought in `reasoning_content` / `reasoning` alongside `content`.
      const msg = choice?.message as
        | {
            readonly content?: string | null;
            readonly reasoning_content?: string | null;
            readonly reasoning?: string | null;
          }
        | undefined;
      let content = msg?.content ?? '';

      if (!content.trim()) {
        // Accept both shapes in one path: if the final-answer field is empty
        // but the reasoning text contains a JSON object (some models answer
        // inside their thinking), parse from the reasoning text.
        const reasoning = (msg?.reasoning_content ?? msg?.reasoning ?? '').trim();
        if (reasoning.includes('{') && reasoning.includes('}')) {
          content = reasoning;
        } else if (reasoning) {
          // Typed so the inference service can retry (smaller batches, then
          // thinking off) instead of failing the capture.
          throw new ThinkingTruncatedError(
            `Model "${cfg.modelName}" spent the whole response on reasoning (thinking mode) without producing an answer — increase max tokens, or disable thinking for this model in LM Studio (model loader → reasoning), or pick an instruct variant`,
          );
        } else {
          const reason: string = choice?.finish_reason ?? 'unknown';
          const hint =
            reason === 'length'
              ? ' — the answer was truncated before any text was produced; increase max tokens (Settings / DPH_MAX_TOKENS) or use a non-reasoning model'
              : reason === 'content_filter'
                ? ' — the provider filtered the response'
                : reason === 'unknown'
                  ? ' — the server did not return a chat completion; check the base URL (LM Studio expects http://localhost:1234/v1) and that the correct model is loaded'
                  : '';
          throw new Error(
            `Model "${cfg.modelName}" returned an empty response (finish_reason=${reason})${hint}`,
          );
        }
      }

      return {
        content,
        usage: result.usage
          ? {
              promptTokens: result.usage.prompt_tokens ?? 0,
              completionTokens: result.usage.completion_tokens ?? 0,
              totalTokens: result.usage.total_tokens ?? 0,
            }
          : undefined,
        modelName: cfg.modelName,
        latencyMs,
      };
    },
  };
}
