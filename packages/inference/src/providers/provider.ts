/**
 * @darkpatternhunter/inference — InferenceProvider interface.
 *
 * Each provider implements this interface. The factory `createInferenceService()`
 * picks the right provider based on `DPHModelConfig.provider`.
 *
 * Unlike the legacy `callAI()` dispatcher which exposed the OpenAI/Anthropic SDK
 * objects directly, this interface is clean and detection-oriented: providers
 * accept a normalized `ProviderChatRequest` and return a `ProviderChatResponse`.
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';

/**
 * A single message in the chat conversation.
 *
 * This is the provider-agnostic message format. Each provider is responsible
 * for converting this to its SDK-specific format (OpenAI ChatCompletionMessageParam,
 * Anthropic MessageParam, etc.).
 *
 * The `content` field can be either a string or an array of content parts
 * (text + image_url), matching the OpenAI multimodal format. Anthropic provider
 * converts image_url parts to Anthropic's base64 image format internally.
 */
export interface ProviderMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content:
    | string
    | readonly ProviderMessagePart[];
}

export type ProviderMessagePart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image_url'; readonly image_url: { readonly url: string } };

/**
 * Request to a provider's `chat()` method.
 */
export interface ProviderChatRequest {
  /** The conversation messages (system + user, typically). */
  readonly messages: readonly ProviderMessage[];
  /** Resolved model config (provider, modelName, vlMode, maxTokens, temperature, etc.). */
  readonly modelConfig: DPHModelConfig;
  /**
   * Response format hint.
   *
   * - `json`     — request JSON output (most providers).
   * - `text`     — plain text output.
   * - `undefined` — let the provider decide.
   */
  readonly responseFormat?: 'json' | 'text';
  /**
   * Ask a thinking-capable model to answer without reasoning (Qwen `/no_think`
   * soft switch + `enable_thinking: false`). Used on the retry after a
   * response that was all reasoning.
   */
  readonly noThink?: boolean;
}

/**
 * Response from a provider's `chat()` method.
 */
export interface ProviderChatResponse {
  /** The raw text content of the model's response. */
  readonly content: string;
  /** Token usage (if the provider reports it). */
  readonly usage?: {
    readonly promptTokens?: number;
    readonly completionTokens?: number;
    readonly totalTokens?: number;
  };
  /** The model name actually used. */
  readonly modelName: string;
  /** Wall-clock latency in milliseconds. */
  readonly latencyMs: number;
}

/**
 * Each provider implements this interface.
 *
 * The factory `createInferenceService(modelConfig)` picks the right provider
 * based on `modelConfig.provider`. Providers are an internal implementation
 * detail — consumers interact with `DetectionInferenceService`, not providers
 * directly.
 */
export interface InferenceProvider {
  /** The provider name (matches `DPHModelConfig.provider`). */
  readonly name: string;
  /** Execute a chat completion. */
  chat(request: ProviderChatRequest): Promise<ProviderChatResponse>;
}

/**
 * Options for the provider factory.
 */
export interface CreateProviderOptions {
  /**
   * Optional fetch override — useful for tests and for environments without
   * a global fetch (rare). Defaults to global fetch.
   */
  readonly fetchImpl?: typeof fetch;
}
