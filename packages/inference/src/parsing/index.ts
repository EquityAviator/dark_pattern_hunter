/**
 * @darkpatternhunter/inference — Public parsing exports.
 */

export {
  safeParseJson,
  extractJSONFromCodeBlock,
  preprocessDoubaoBboxJson,
  stripThinkBlocks,
  salvageFromThinking,
  ThinkingTruncatedError,
} from './response-parser.js';
export type { ThinkStripResult } from './response-parser.js';
export {
  validateAutoLabel,
  validateAutoLabels,
  normalizeCategory,
  elementHintToLocation,
  isConfidenceAcceptable,
  MIN_BBOX_DIMENSION,
  NORMALIZED_DETECTION_THRESHOLD,
  MIN_CONFIDENCE,
} from './response-validator.js';
export {
  adaptBbox,
  adaptQwenBbox,
  adaptDoubaoBbox,
  adaptGeminiBbox,
  normalized01000,
  DEFAULT_BBOX_SIZE,
} from './bbox-normalizer.js';
