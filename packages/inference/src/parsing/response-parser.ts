/**
 * @darkpatternhunter/inference — Response parser (safeParseJson).
 *
 * Behaviorally equivalent: legacy `safeParseJson()`, `extractJSONFromCodeBlock()`,
 * and `preprocessDoubaoBboxJson()` from `packages/core/src/ai-model/service-caller/index.ts`.
 *
 * Equivalence tests are in `tests/response-parser.test.ts`.
 */

import { jsonrepair } from 'jsonrepair';
import type { VLMode } from '@darkpatternhunter/configuration';

/**
 * Extract a JSON object string from a model response.
 *
 * Behaviorally equivalent: legacy `extractJSONFromCodeBlock()`.
 *
 * Order of attempts:
 *   1. Match a JSON object directly (`^\s*(\{[\s\S]*\})\s*$`).
 *   2. Match a JSON object inside a markdown code block.
 *   3. Find any JSON-like structure (`\{[\s\S]*\}`).
 *   4. Fall back to the original response.
 *
 * @param response - The raw model response text.
 * @returns The extracted JSON string (or the original response if no JSON found).
 */
export function extractJSONFromCodeBlock(response: string): string {
  try {
    // 1. Direct JSON object match.
    const jsonMatch = response.match(/^\s*(\{[\s\S]*\})\s*$/);
    if (jsonMatch) {
      return jsonMatch[1];
    }

    // 2. JSON inside a markdown code block.
    const codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
    if (codeBlockMatch) {
      return codeBlockMatch[1];
    }

    // 3. Any JSON-like structure in the text.
    const jsonLikeMatch = response.match(/\{[\s\S]*\}/);
    if (jsonLikeMatch) {
      return jsonLikeMatch[0];
    }
  } catch {
    // Fall through.
  }
  return response;
}

/**
 * Preprocess a Doubao-Vision bbox JSON string.
 *
 * Behaviorally equivalent: legacy `preprocessDoubaoBboxJson()`.
 *
 * Doubao-Vision sometimes returns bbox arrays with values separated by spaces
 * instead of commas: `[940 445 969 490]` instead of `[940, 445, 969, 490]`.
 * This function replaces `\d+ \d+` patterns with `\d+,\d+` inside `bbox`
 * fields, iteratively until no more space-separated pairs remain.
 *
 * Only runs if the input contains the string `bbox`.
 */
export function preprocessDoubaoBboxJson(input: string): string {
  if (input.includes('bbox')) {
    // Replace all `\d+\s+\d+` with `\d+,\d+` iteratively until stable.
    while (/\d+\s+\d+/.test(input)) {
      input = input.replace(/(\d+)\s+(\d+)/g, '$1,$2');
    }
  }
  return input;
}

/**
 * Result of stripping chain-of-thought blocks from a model response.
 */
export interface ThinkStripResult {
  /** Text remaining after all thinking blocks are removed (the answer). */
  readonly answer: string;
  /** Concatenated contents of the thinking blocks (closed + dangling). */
  readonly thinking: string;
  /** True if at least one *closed* thinking block was removed. */
  readonly hadThinkBlocks: boolean;
  /** True if a thinking block was opened but never closed (truncated mid-thought). */
  readonly unclosedThink: boolean;
}

const CLOSED_THINK_RE = /<(think|thinking|thought|reasoning)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
const OPEN_THINK_RE = /<(?:think|thinking|thought|reasoning)\b[^>]*>/i;
const ANY_THINK_TAG_RE = /<\/?(?:think|thinking|thought|reasoning)\b[^>]*>/gi;

/**
 * Strip `<think>` / `<thinking>` style chain-of-thought blocks from a response.
 *
 * Reasoning models served through OpenAI-compatible endpoints (Qwen3 in
 * LM Studio, DeepSeek-R1 distills, ...) sometimes emit their chain of thought
 * *inside* `message.content` wrapped in think tags, before the final JSON.
 */
export function stripThinkBlocks(input: string): ThinkStripResult {
  let thinking = '';
  let hadThinkBlocks = false;

  let stripped = input.replace(CLOSED_THINK_RE, (_m, _tag: string, inner: string) => {
    hadThinkBlocks = true;
    thinking += inner + '\n';
    return '';
  });

  let unclosedThink = false;
  const openMatch = stripped.match(OPEN_THINK_RE);
  if (openMatch) {
    // Everything from a dangling open tag onward is thinking, not an answer.
    unclosedThink = true;
    const idx = stripped.indexOf(openMatch[0]);
    thinking += stripped.slice(idx + openMatch[0].length);
    stripped = stripped.slice(0, idx);
  }

  // A stray CLOSING tag with no opening counterpart also marks thinking
  // output (the chat template sometimes swallows the opening `<think>`).
  if (!hadThinkBlocks && !unclosedThink && /<\/(?:think|thinking|thought|reasoning)\b[^>]*>/i.test(stripped)) {
    hadThinkBlocks = true;
  }

  // Remove stray closing tags that had no opening counterpart.
  stripped = stripped.replace(ANY_THINK_TAG_RE, '');

  return {
    answer: stripped.trim(),
    thinking: thinking.trim(),
    hadThinkBlocks,
    unclosedThink,
  };
}

/**
 * Run the full parse ladder (point-tuple → direct → repair → doubao) on one
 * candidate text. Returns `undefined` when nothing worked (never throws).
 */
function tryParseCandidate(text: string, vlMode?: VLMode): unknown | undefined {
  const cleanJsonString = extractJSONFromCodeBlock(text);

  // 1. Point-tuple parsing: (123, 456) → [123, 456]
  const pointMatch = cleanJsonString.match(/\((\d+)\s*,\s*(\d+)\)/);
  if (pointMatch) {
    return pointMatch.slice(1).map(Number);
  }

  // 2. Direct JSON.parse.
  try {
    return JSON.parse(cleanJsonString);
  } catch {
    // Fall through.
  }

  // 3. jsonrepair.
  try {
    return JSON.parse(jsonrepair(cleanJsonString));
  } catch {
    // Fall through.
  }

  // 4. Doubao/UI-TARS preprocessing.
  if (vlMode === 'doubao-vision' || vlMode === 'vlm-ui-tars') {
    try {
      const preprocessed = preprocessDoubaoBboxJson(cleanJsonString);
      return JSON.parse(jsonrepair(preprocessed));
    } catch {
      // Fall through.
    }
  }

  return undefined;
}

/** Keep UI error messages readable — never dump a wall of thinking text. */
function truncateForError(text: string, max = 400): string {
  return text.length > max ? `${text.slice(0, max)}… (${text.length} chars total)` : text;
}

/**
 * Does a parsed value look like a detection/verification answer rather than
 * jsonrepair's prose→word-array artifact?
 */
function looksLikeDetectionResult(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0 && value.every((v) => typeof v === 'object' && v !== null);
  }
  if (typeof value === 'object' && value !== null) {
    const keys = new Set(Object.keys(value as Record<string, unknown>));
    return (
      keys.has('patterns') ||
      keys.has('category') ||
      keys.has('confirmed') ||
      keys.has('summary')
    );
  }
  return false;
}

/**
 * Thrown when a reasoning model spent the whole response budget on thinking
 * and no JSON answer could be recovered. The inference service catches this
 * to retry once with an escalated token budget.
 */
export class ThinkingTruncatedError extends Error {
  override readonly name = 'ThinkingTruncatedError';
  constructor(message?: string) {
    super(
      message ??
        'The model spent the entire response on reasoning (thinking mode) without producing the JSON answer — ' +
          'increase max tokens (DPH_MAX_TOKENS), disable thinking for this model in LM Studio ' +
          '(model loader → Reasoning), or choose an instruct variant.',
    );
  }
}

/**
 * Salvage a detection result from chain-of-thought text.
 *
 * Reasoning models often draft the final JSON *inside* their thinking and get
 * truncated before writing the answer. Strategy:
 *   1. Run the whole thinking text through the normal parse ladder.
 *   2. Scan `{` positions from the END backwards and repair each fragment
 *      with jsonrepair (which null-fills and closes truncated structures):
 *      - the first fragment that repairs to a TOP-LEVEL answer shape
 *        (`patterns` / `summary` / `confirmed`) wins — the latest draft is
 *        the model's final decision;
 *      - a bare pattern object (`category`) or object array is kept only as
 *        a fallback, so the enclosing `{"patterns": [` draft is preferred.
 */
export function salvageFromThinking(
  thinking: string,
  vlMode?: VLMode,
): unknown | undefined {
  const whole = tryParseCandidate(thinking, vlMode);
  if (whole !== undefined && looksLikeDetectionResult(whole)) return whole;

  const isTopLevelAnswer = (v: unknown): boolean =>
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    ('patterns' in v || 'summary' in v || 'confirmed' in v);

  const starts: number[] = [];
  const MAX_CANDIDATES = 12;
  for (
    let i = thinking.lastIndexOf('{');
    i >= 0 && starts.length < MAX_CANDIDATES;
    i = thinking.lastIndexOf('{', i - 1)
  ) {
    starts.push(i);
  }

  let bareFallback: unknown | undefined;
  for (const idx of starts) {
    try {
      const repaired = JSON.parse(jsonrepair(thinking.slice(idx)));
      if (isTopLevelAnswer(repaired)) return repaired;
      if (bareFallback === undefined && looksLikeDetectionResult(repaired)) {
        bareFallback = repaired;
      }
    } catch {
      // Not a JSON start — try the previous one.
    }
  }

  return bareFallback;
}

/**
 * Safely parse a JSON response from a VLM.
 *
 * Behaviorally equivalent: legacy `safeParseJson()`, extended with
 * reasoning-model support: `<think>…</think>` blocks are stripped first,
 * the text after them is parsed, and (as a salvage step) a JSON object
 * drafted *inside* the thinking — even truncated mid-write — is recovered.
 *
 * @param input - The raw model response text.
 * @param vlMode - Optional VL mode (controls Doubao/UI-TARS preprocessing).
 * @returns The parsed JSON value (any shape), or a number[] for point-tuple inputs.
 * @throws {ThinkingTruncatedError} when a reasoning model produced no recoverable answer.
 */
export function safeParseJson(
  input: string,
  vlMode?: VLMode,
): unknown {
  if (!input || !input.trim()) {
    throw new Error(
      'The model returned an empty response — there is no JSON to parse. ' +
        'Check the model name/API key in Settings, or increase max tokens. ' +
        'Set DPH_DEBUG=* to see the raw provider reply.',
    );
  }

  const { answer, thinking, hadThinkBlocks, unclosedThink } = stripThinkBlocks(input);

  if (hadThinkBlocks || unclosedThink) {
    // Reasoning model: prefer the answer text that follows the thinking.
    // jsonrepair is aggressive (prose becomes a word-array), so the think
    // path only accepts a detection-shaped object as a valid result.
    if (answer) {
      const parsed = tryParseCandidate(answer, vlMode);
      if (parsed !== undefined && looksLikeDetectionResult(parsed)) return parsed;
    }
    // The model may have drafted the JSON inside its thinking — salvage it.
    if (thinking) {
      const salvaged = salvageFromThinking(thinking, vlMode);
      if (salvaged !== undefined) return salvaged;
    }
    throw new ThinkingTruncatedError();
  }

  const parsed = tryParseCandidate(input, vlMode);
  if (parsed !== undefined) return parsed;

  throw new Error(`failed to parse json response: ${truncateForError(input)}`);
}
