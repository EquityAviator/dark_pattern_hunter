/**
 * @darkpatternhunter/domain — Pure leaf utilities.
 *
 * Migration target: replaces the small generic helpers from the legacy
 * `@darkpatternhunter/shared/utils` (uuid, sleep, clamp) that consumers
 * across Host/extension/Node need. Zero dependencies, browser-safe.
 */

/**
 * Generate an RFC-4122 v4 UUID.
 *
 * Uses `crypto.randomUUID` when available (browsers, service workers,
 * Node >= 19) and falls back to a `getRandomValues` polyfill otherwise.
 *
 * Behaviorally equivalent: legacy `uuid()` in `shared/utils.ts`.
 */
export function uuid(): string {
  const g: any = globalThis as any;
  if (typeof g.crypto !== 'undefined' && typeof g.crypto.randomUUID === 'function') {
    return g.crypto.randomUUID() as string;
  }
  if (typeof g.crypto !== 'undefined' && typeof g.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    g.crypto.getRandomValues(bytes);
    // Per RFC-4122 §4.4: set the four most significant bits to the version,
    // and the two most significant bits of clock_seq_hi_and_reserved.
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex: string[] = [];
    for (const b of bytes) {
      hex.push(b.toString(16).padStart(2, '0'));
    }
    return (
      `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-` +
      `${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-` +
      `${hex.slice(10, 16).join('')}`
    );
  }
  // Last-resort Math.random fallback (non-cryptographic).
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Promise-based sleep. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Clamp a number to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Clamp a number to [0, 1]. */
export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Deterministic FNV-1a 32-bit hash of a string (for screenshot change detection). */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export * from './language.js';
