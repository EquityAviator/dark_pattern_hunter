/**
 * @darkpatternhunter/inference — Anthropic Claude provider.
 *
 * Behaviorally equivalent: legacy `createChatClient()` branch where
 * `useAnthropicSdk === true` — uses the `@anthropic-ai/sdk` Anthropic client
 * with `dangerouslyAllowBrowser: true`.
 *
 * Anthropic's message format differs from OpenAI's: image content is a
 * `{type: 'image', source: {type: 'base64', media_type, data}}` object
 * rather than `{type: 'image_url', image_url: {url}}`. We convert here.
 *
 * The legacy code parsed the base64 data URL with `parseBase64()` from
 * `@darkpatternhunter/shared/img` to extract the MIME type and body. We
 * reimplement that small helper inline (no dependency on shared/img).
 */

import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import Anthropic from '@anthropic-ai/sdk';
import type {
  InferenceProvider,
  ProviderChatRequest,
  ProviderChatResponse,
  ProviderMessage,
  ProviderMessagePart,
} from './provider.js';

/**
 * Parse a `data:image/png;base64,...` URL into its MIME type and base64 body.
 *
 * Behaviorally equivalent: legacy `parseBase64()` from shared/img/transform.ts.
 */
function parseBase64DataUrl(full: string): { readonly mimeType: string; readonly body: string } {
  const separator = ';base64,';
  const index = full.indexOf(separator);
  if (index === -1) {
    throw new Error(`Invalid base64 data URL (missing ";base64,"): ${full.slice(0, 50)}...`);
  }
  return {
    mimeType: full.slice(5, index), // skip `data:`
    body: full.slice(index + separator.length),
  };
}

/**
 * Convert a single OpenAI-format content part to Anthropic format.
 *
 * Returns a `TextBlockParam` for text parts or an `ImageBlockParam` for
 * image parts (the two valid content-block types for user messages in
 * Anthropic SDK 0.30.x).
 */
function convertContentPart(
  part: ProviderMessagePart,
): Anthropic.TextBlockParam | Anthropic.ImageBlockParam {
  if (part.type === 'image_url') {
    const { mimeType, body } = parseBase64DataUrl(part.image_url.url);
    return {
      source: { type: 'base64', media_type: mimeType, data: body },
      type: 'image',
    } as Anthropic.ImageBlockParam;
  }
  // Text part
  return { type: 'text', text: part.text };
}

/**
 * Convert provider-agnostic messages to Anthropic SDK format.
 *
 * Anthropic separates the system message from the conversation. The legacy
 * code mapped all messages to `role: 'user'` and pulled the system message
 * out separately — we preserve that behavior, but we also keep assistant
 * messages if present (the legacy code dropped them, but our prompts never
 * use multi-turn conversations, so this is safe).
 */
export function toAnthropicMessages(
  messages: readonly ProviderMessage[],
): { readonly system: string; readonly messages: Anthropic.MessageParam[] } {
  let system = 'You are a versatile professional in software UI automation';
  const anthropicMessages: Anthropic.MessageParam[] = [];

  for (const m of messages) {
    if (m.role === 'system') {
      // Legacy behavior: system message replaces the default system prompt.
      system = typeof m.content === 'string' ? m.content : m.content.map((p) => p.type === 'text' ? p.text : '').join('\n');
      continue;
    }
    const content: string | Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam> =
      typeof m.content === 'string'
        ? m.content
        : m.content.map(convertContentPart);
    anthropicMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content,
    });
  }

  // Anthropic requires at least one user message; if none, fall back to a placeholder.
  if (anthropicMessages.length === 0) {
    anthropicMessages.push({ role: 'user', content: 'Analyze this page.' });
  }

  return { system, messages: anthropicMessages };
}

/**
 * Create the Anthropic provider.
 */
export function createAnthropicProvider(modelConfig: DPHModelConfig): InferenceProvider {
  const apiKey = modelConfig.apiKey;
  if (!apiKey) {
    throw new Error('Anthropic provider requires an API key (DPHModelConfig.apiKey)');
  }
  const client = new Anthropic({
    apiKey,
    // Registry base URLs end in /v1; the SDK adds /v1/messages itself.
    // Custom Anthropic-compatible gateways come through here too.
    ...(modelConfig.baseUrl ? { baseURL: modelConfig.baseUrl.replace(/\/v1\/?$/, '') } : {}),
    dangerouslyAllowBrowser: true,
  });

  return {
    name: 'anthropic',
    async chat(request: ProviderChatRequest): Promise<ProviderChatResponse> {
      const cfg = request.modelConfig;
      const { system, messages } = toAnthropicMessages(request.messages);
      const temperature = cfg.vlMode === 'vlm-ui-tars' ? 0.0 : cfg.temperature;
      const maxTokens = cfg.maxTokens;

      const start = Date.now();
      // @anthropic-ai/sdk: client.messages.create()
      // Note: response_format is not supported by Anthropic — the prompt must
      // instruct the model to return JSON. We don't pass responseFormat here.
      const result = await client.messages.create({
        model: cfg.modelName,
        system,
        messages,
        temperature,
        max_tokens: maxTokens,
      });

      const latencyMs = Date.now() - start;
      // Concatenate all text blocks.
      const content = result.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');
      if (!content.trim()) {
        throw new Error(
          `Model "${cfg.modelName}" returned an empty response (stop_reason=${result.stop_reason ?? 'unknown'})${
            result.stop_reason === 'max_tokens'
              ? ' — increase max tokens (DPH_MAX_TOKENS)'
              : ''
          }`,
        );
      }

      return {
        content,
        usage: result.usage
          ? {
              promptTokens: result.usage.input_tokens ?? 0,
              completionTokens: result.usage.output_tokens ?? 0,
              totalTokens:
                (result.usage.input_tokens ?? 0) + (result.usage.output_tokens ?? 0),
            }
          : undefined,
        modelName: cfg.modelName,
        latencyMs,
      };
    },
  };
}
