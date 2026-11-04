/**
 * Capability hints for model lists that carry no capability data
 * (OpenAI, Anthropic, Gemini, most Chinese vendors, plain /v1/models).
 *
 * Only used to fill fields the provider did not report; anything not matched
 * stays unknown (shown as such in the UI, overridable per model).
 */

export interface CapabilityHint {
  vision?: boolean;
  tools?: boolean;
  reasoning?: boolean;
}

const RULES: readonly { test: RegExp; hint: CapabilityHint }[] = [
  // Vision-capable families.
  { test: /claude/i, hint: { vision: true, tools: true } },
  { test: /gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-5|chatgpt-4o|\bo[34](-mini)?\b/i, hint: { vision: true, tools: true } },
  { test: /gemini/i, hint: { vision: true, tools: true } },
  { test: /gemma-?3|gemma-?4/i, hint: { vision: true } },
  { test: /qwen[\d.]*-?vl|qvq|qwen3\.5|qwen-?omni|qwen3-omni/i, hint: { vision: true, tools: true } },
  {
    test: /llava|bakllava|moondream|minicpm-?v|internvl|pixtral|llama-?3\.2-.*vision|llama-?4|glm-4\.?\d*v|glm-?4v|kimi-vl|kimi-k2\.5|step-1[vo]|step-3|grok-4|grok-.*vision|doubao.*(vision|seed)|ernie.*vl|ernie-4\.5|hunyuan.*vision|yi-vision|mistral-(small|medium)-3|phi-4-multimodal|ui-tars|minimax-vl|abab.*vision/i,
    hint: { vision: true },
  },
  // Text models with tool calling.
  { test: /deepseek-(chat|v3|reasoner)|deepseek-r1/i, hint: { vision: false, tools: true } },
  { test: /qwen|qwq/i, hint: { tools: true } },
  { test: /mistral|mixtral|codestral|ministral/i, hint: { tools: true } },
  { test: /llama-?3\.[13]|llama-?3-/i, hint: { tools: true } },
  { test: /glm-4|glm-z|kimi|moonshot|minimax|abab|doubao|ernie|hunyuan|step-|yi-|baichuan|grok/i, hint: { tools: true } },
  // Reasoning (thinking) models.
  { test: /qwen3|qwq|deepseek-r1|reasoner|thinking|\br1\b|-r1-|magistral|gpt-oss|\bo[134]\b|gpt-5|glm-z1|kimi-k2-thinking/i, hint: { reasoning: true } },
];

/** Merged hint for a model id (earlier rules win per field). */
export function capabilityHint(modelId: string): CapabilityHint {
  const out: CapabilityHint = {};
  for (const { test, hint } of RULES) {
    if (!test.test(modelId)) continue;
    if (out.vision === undefined && hint.vision !== undefined) out.vision = hint.vision;
    if (out.tools === undefined && hint.tools !== undefined) out.tools = hint.tools;
    if (out.reasoning === undefined && hint.reasoning !== undefined) out.reasoning = hint.reasoning;
  }
  return out;
}

/** Ids that are not chat models (embeddings, speech, image generation, moderation). */
export const NON_CHAT_MODEL =
  /embed|rerank|whisper|\btts\b|text-to-speech|transcri|dall-e|gpt-image|imagen|sora|moderation|davinci-00|babbage|-audio|realtime|veo-|stable-diffusion|flux/i;
