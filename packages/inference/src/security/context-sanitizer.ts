/**
 * @darkpatternhunter/inference — Context sanitizer.
 *
 * NEW (no legacy equivalent).
 *
 * Provides three defenses against prompt-injection attacks via page content:
 *
 *   1. `sanitizeDOM(html)` — strips `<script>`, `<style>`, HTML comments,
 *      event handler attributes (`onclick`, `onload`, etc.), and `data-*`
 *      attributes that could carry injection text. Returns clean HTML.
 *
 *   2. `redactPII(text)` — masks email addresses, phone numbers, credit
 *      card numbers, and JWT/session tokens with `[REDACTED-TYPE]` placeholders.
 *      Prevents accidental PII leakage into model logs or training data.
 *
 *   3. `wrapUntrustedContent(text)` — wraps content in `<untrusted_content>`
 *      XML delimiters. Re-exported from prompt-context.ts.
 *
 * The DOM sanitizer is intentionally conservative: it removes anything that
 * could carry executable code or instructions the VLM might interpret. It
 * preserves the visible structure (tags, classes, text) so the VLM still has
 * rich DOM evidence to reason about.
 */

/**
 * Strip dangerous content from a DOM HTML string.
 *
 * Removes:
 *   - `<script>...</script>` blocks (entirely)
 *   - `<style>...</style>` blocks (entirely)
 *   - `<noscript>...</noscript>` blocks
 *   - `<template>...</template>` blocks
 *   - `<iframe>...</iframe>` blocks (entirely, including content)
 *   - HTML comments `<!-- ... -->`
 *   - Event handler attributes: `on*` (onclick, onload, onerror, onmouseover, etc.)
 *   - `data-*` attributes (could carry injection text)
 *   - `javascript:` URLs in `href`/`src` attributes
 *
 * Preserves:
 *   - All visible tags (div, span, button, etc.)
 *   - Class names and IDs (useful for VLM reasoning)
 *   - Visible text content
 *   - ARIA attributes (accessibility info is useful evidence)
 *
 * This is a regex-based sanitizer. For full safety, callers should also wrap
 * the sanitized DOM in `<untrusted_content>` (see `wrapUntrustedContent`).
 */
export function sanitizeDOM(html: string): string {
  let out = html;

  // Remove <script>...</script>, <style>...</style>, <noscript>, <template>, <iframe> entirely.
  // Case-insensitive, non-greedy, DOTALL (use [\s\S] for cross-line).
  out = out.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  out = out.replace(/<style\b[\s\S]*?<\/style>/gi, '');
  out = out.replace(/<noscript\b[\s\S]*?<\/noscript>/gi, '');
  out = out.replace(/<template\b[\s\S]*?<\/template>/gi, '');
  out = out.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '');
  // Self-closing iframes (rare but possible).
  out = out.replace(/<iframe\b[^>]*\/>/gi, '');

  // Remove HTML comments.
  out = out.replace(/<!--[\s\S]*?-->/g, '');

  // Remove event handler attributes (on*=...).
  // Match `onFoo` followed by `=` and a quoted value.
  // Also catches `onfoo` (case-insensitive).
  out = out.replace(/\son[a-zA-Z]+\s*=\s*"[^"]*"/gi, '');
  out = out.replace(/\son[a-zA-Z]+\s*=\s*'[^']*'/gi, '');
  // Unquoted on*=value
  out = out.replace(/\son[a-zA-Z]+\s*=\s*[^\s>]+/gi, '');

  // Remove data-* attributes (could carry injection text).
  out = out.replace(/\sdata-[a-zA-Z0-9_-]+\s*=\s*"[^"]*"/gi, '');
  out = out.replace(/\sdata-[a-zA-Z0-9_-]+\s*=\s*'[^']*'/gi, '');
  out = out.replace(/\sdata-[a-zA-Z0-9_-]+\s*=\s*[^\s>]+/gi, '');

  // Remove javascript: URLs in href/src.
  out = out.replace(/(href|src)\s*=\s*"\s*javascript:[^"]*"/gi, '$1="#"');
  out = out.replace(/(href|src)\s*=\s*'\s*javascript:[^']*'/gi, '$1="#"');

  return out;
}

/**
 * Redact PII from a text string.
 *
 * Masks:
 *   - Email addresses → `[REDACTED-EMAIL]`
 *   - Phone numbers (various formats) → `[REDACTED-PHONE]`
 *   - Credit card numbers (13–19 digit groups) → `[REDACTED-CC]`
 *   - JWT tokens (3 base64 parts separated by dots) → `[REDACTED-JWT]`
 *   - Generic session tokens (long hex / base64 strings) → `[REDACTED-TOKEN]`
 *
 * The redaction is conservative: it errs on the side of false positives (masking
 * anything that looks like PII) rather than false negatives (letting PII
 * through).
 */
export function redactPII(text: string): string {
  let out = text;

  // Email addresses.
  // Use a conservative pattern: word chars, dots, plus, hyphens, then @, then domain.
  out = out.replace(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    '[REDACTED-EMAIL]',
  );

  // Credit card numbers (13–19 digits, possibly space/dash separated).
  // Match groups of 4 digits separated by space or dash, with 13–19 total digits.
  out = out.replace(
    /\b(?:\d[ -]?){13,19}\b/g,
    '[REDACTED-CC]',
  );

  // JWT tokens (three base64url parts separated by dots, total length > 40).
  // eyJ... format.
  out = out.replace(
    /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    '[REDACTED-JWT]',
  );

  // Generic session tokens — long hex strings (>=32 chars) or long base64 strings (>=40 chars).
  // Conservative: only match tokens that look like deliberate secrets.
  out = out.replace(
    /\b[a-f0-9]{32,}\b/gi,
    '[REDACTED-TOKEN]',
  );
  // Long base64 strings (40+ chars, only base64 alphabet) — but skip JSON-like content.
  out = out.replace(
    /\b[A-Za-z0-9+/]{40,}={0,2}\b/g,
    (match) => {
      // Don't redact if it's clearly JSON or contains structural chars.
      if (match.includes('{') || match.includes('}')) return match;
      return '[REDACTED-TOKEN]';
    },
  );

  // Phone numbers — various formats.
  // International format: +<country><number>, with optional spaces/dashes.
  out = out.replace(
    /\+\d{1,3}[\s-]?\(?\d{1,4}\)?[\s-]?\d{1,4}[\s-]?\d{1,4}[\s-]?\d{0,4}/g,
    '[REDACTED-PHONE]',
  );
  // US format: (XXX) XXX-XXXX
  out = out.replace(
    /\(\d{3}\)\s*\d{3}[\s-]\d{4}/g,
    '[REDACTED-PHONE]',
  );
  // Generic 10+ digit groups separated by spaces/dashes (after international match).
  out = out.replace(
    /\b\d{3}[\s-]\d{3}[\s-]\d{4}\b/g,
    '[REDACTED-PHONE]',
  );

  return out;
}

/**
 * Sanitize DOM + redact PII in one pass.
 *
 * Convenience: most callers want both. The DOM sanitizer runs first (it
 * operates on the HTML structure), then PII redaction runs on the result
 * (operating on the visible text + attribute values that survived).
 */
export function sanitizeAndRedact(html: string): string {
  return redactPII(sanitizeDOM(html));
}

export { wrapUntrustedContent } from './prompt-context.js';
export type { PromptContext, TrustedPromptContent, UntrustedPromptContent, buildPromptContext } from './prompt-context.js';
