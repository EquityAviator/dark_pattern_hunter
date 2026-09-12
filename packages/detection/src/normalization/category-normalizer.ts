/**
 * @darkpatternhunter/detection — Category normalizer.
 *
 * Migration target: replaces `normalizeCategory` in
 * `apps/chrome-extension/src/utils/autoLabeling.ts`.
 *
 * Behavioral parity:
 *   - Case-insensitive match against canonical taxonomy.
 *   - Fallback to alternate-label map (e.g., 'scarcity' → 'Scarcity & Popularity').
 */

import { DARK_PATTERN_TAXONOMY, ALTERNATE_LABEL_MAP, asDarkPatternCategory, type DarkPatternCategory } from '@darkpatternhunter/domain';

/**
 * Normalize a raw category string to a canonical DarkPatternCategory.
 *
 * Behaviorally equivalent: legacy `normalizeCategory()`.
 *
 * @returns The canonical category, or `null` if no match.
 */
export function normalizeCategory(raw: string): DarkPatternCategory | null {
  if (!raw) return null;

  // 1. Direct case-insensitive match against canonical taxonomy.
  const direct = DARK_PATTERN_TAXONOMY.find(
    (cat) => cat.toLowerCase() === raw.toLowerCase(),
  );
  if (direct) {
    return asDarkPatternCategory(direct);
  }

  // 2. Partial match (legacy behavior: "fomo" matches "FOMO / Urgency").
  const partial = DARK_PATTERN_TAXONOMY.find(
    (cat) => cat.toLowerCase().includes(raw.toLowerCase()) || raw.toLowerCase().includes(cat.toLowerCase()),
  );
  if (partial) {
    return asDarkPatternCategory(partial);
  }

  // 3. Alternate-label map.
  const alternate = ALTERNATE_LABEL_MAP[raw.toLowerCase()];
  if (alternate) {
    return alternate;
  }

  return null;
}
