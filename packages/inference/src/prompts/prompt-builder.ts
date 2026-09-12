/**
 * @darkpatternhunter/inference — PromptBuilder interface.
 *
 * Each prompt variant implements this interface. The inference service picks
 * the right builder based on `DetectionRequest.promptVariant`.
 *
 * Builders return a list of `ProviderMessage` objects (system + user), ready
 * to pass to `InferenceProvider.chat()`.
 */

import type { ProviderMessage } from '../providers/provider.js';
import type { PromptContext } from '../security/prompt-context.js';
import type { DetectionLanguage } from '../inference-request.js';

/**
 * A prompt builder produces the system + user messages for a VLM call.
 *
 * Builders must:
 *   - Use `PromptContext.trusted` for instructions and taxonomy (direct inclusion).
 *   - Wrap `PromptContext.untrusted` content in `<untrusted_content>` delimiters
 *     before concatenation (prompt-injection defense).
 *   - Preserve the legacy prompt text faithfully (do NOT rewrite the prompts).
 */
export interface PromptBuilder {
  /** The prompt variant this builder handles. */
  readonly variant: string;
  /** Build the messages. */
  build(ctx: PromptContext): readonly ProviderMessage[];
}

/**
 * Common helpers for prompt builders.
 */

/**
 * Format the taxonomy as a bulleted list for inclusion in prompts.
 *
 * Each entry: `- <Label>: <definition>`
 */
export function formatTaxonomyList(
  taxonomy: readonly { readonly label: string; readonly definition: string }[],
): string {
  return taxonomy.map((e) => `- ${e.label}: ${e.definition}`).join('\n');
}

/**
 * Format the taxonomy as a simple newline-separated label list.
 *
 * Used by the AUTO_LABELING_PROMPT (`${DARK_PATTERN_TAXONOMY.join('\n')}`).
 */
export function formatTaxonomyLabels(
  taxonomy: readonly { readonly label: string }[],
): string {
  return taxonomy.map((e) => e.label).join('\n');
}

/**
 * Format the taxonomy as a comma-separated label list.
 *
 * Used by the DOM-only prompt (`${DARK_PATTERN_TAXONOMY.join(', ')}`).
 */
export function formatTaxonomyLabelsComma(
  taxonomy: readonly { readonly label: string }[],
): string {
  return taxonomy.map((e) => e.label).join(', ');
}

/**
 * Pick a language-appropriate string from a { english, urdu } map.
 */
export function pickLanguage<T>(map: { readonly english: T; readonly urdu: T }, language: DetectionLanguage): T {
  return map[language];
}
