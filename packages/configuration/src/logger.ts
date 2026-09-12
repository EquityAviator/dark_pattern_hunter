/**
 * @darkpatternhunter/configuration — Namespaced debug logger.
 *
 * Migration target: replaces `@darkpatternhunter/shared/logger` (getDebug),
 * which was backed by the `debug` npm package with a MIDSCENE-specific
 * enable/disable protocol.
 *
 * Behavioral parity:
 *   - `getDebug(namespace)` returns a callable `(format?, ...args)` logger.
 *   - A logger is enabled when its namespace matches the enabled pattern:
 *       * exact match              — 'live-guard'
 *       * prefix match with ':'    — 'live-guard:rag' is enabled by 'live-guard'
 *       * wildcard '*'             — enables everything
 *       * comma-separated list     — 'live-guard,detection:*'
 *   - Enable sources (first found wins):
 *       1. `DPH_DEBUG` on globalThis (works in browser / service worker)
 *       2. localStorage `DPH_DEBUG` (side panel / pages)
 *       3. process.env.DPH_DEBUG (Node)
 *   - `.enabled` is a readable/writable property for programmatic toggling.
 *
 * Improvements:
 *   - Zero dependencies (no `debug` npm package).
 *   - Safe in environments without console (no-ops).
 */

type DebugLogger = ((...args: unknown[]) => void) & {
  enabled: boolean;
  namespace: string;
  extend(sub: string): DebugLogger;
};

function readEnablePattern(): string {
  try {
    const g = globalThis as any;
    if (typeof g.DPH_DEBUG === 'string') return g.DPH_DEBUG;
    if (typeof g.localStorage !== 'undefined' && g.localStorage) {
      const v = g.localStorage.getItem('DPH_DEBUG');
      if (typeof v === 'string' && v.length > 0) return v;
    }
    if (typeof g.process !== 'undefined' && g.process?.env?.DPH_DEBUG) {
      return String(g.process.env.DPH_DEBUG);
    }
  } catch {
    // Accessing process/localStorage can throw in sandboxed contexts.
  }
  return '';
}

let enablePattern = '';
let enableRegex: RegExp | null = null;

function refreshEnableRegex(): void {
  const pattern = readEnablePattern();
  if (pattern === enablePattern) return;
  enablePattern = pattern;
  if (!pattern) {
    enableRegex = null;
    return;
  }
  try {
    const escaped = pattern
      .trim()
      .split(/[,\s]+/)
      .filter(Boolean)
      .map((term) => term.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'));
    enableRegex = escaped.length > 0 ? new RegExp(`^(?:${escaped.join('|')})$`) : null;
  } catch {
    enableRegex = null;
  }
}

function namespaceEnabled(namespace: string): boolean {
  refreshEnableRegex();
  if (!enableRegex) return false;
  return enableRegex.test(namespace);
}

/**
 * Globally enable/disable namespaces at runtime (mirrors `debug.enable`).
 * Example: `enableDebug('detection,live-guard:*')`.
 */
export function enableDebug(pattern: string): void {
  enablePattern = pattern;
  enableRegex = null;
  try {
    (globalThis as any).DPH_DEBUG = pattern;
  } catch {
    // ignore
  }
  refreshEnableRegex();
  // Force re-evaluation on next lazy check by clearing cached states.
  for (const [, logger] of cache) {
    logger.enabled = namespaceEnabled(logger.namespace);
  }
}

export function disableDebug(): void {
  enableDebug('');
}

const cache = new Map<string, DebugLogger>();

/**
 * Create (or fetch cached) a namespaced logger.
 *
 * Behaviorally equivalent: legacy `getDebug(namespace)`.
 */
export function getDebug(namespace: string): DebugLogger {
  const existing = cache.get(namespace);
  if (existing) return existing;

  const logger = ((...args: unknown[]) => {
    // Re-check lazily so runtime enable/disable works without re-creating.
    if (!logger.enabled) {
      const enabled = namespaceEnabled(namespace);
      logger.enabled = enabled;
      if (!enabled) return;
    }
    try {
      if (typeof console === 'undefined') return;
      const method = console.debug ?? console.log;
      if (!method) return;
      method.call(console, `[DPH:${namespace}]`, ...args);
    } catch {
      // never let logging crash the app
    }
  }) as DebugLogger;

  logger.namespace = namespace;
  logger.enabled = namespaceEnabled(namespace);
  logger.extend = (sub: string) => getDebug(`${namespace}:${sub}`);

  cache.set(namespace, logger);
  return logger;
}
