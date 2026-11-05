/**
 * Cost and speed of the navigator's model calls (Phase 5 evaluation).
 *
 * Wraps the fetch the agent's LLM client uses: each HTTP call is timed, and
 * its token usage is read from a copy of the response (OpenAI-style
 * `usage.prompt_tokens` / `completion_tokens`, or Anthropic-style
 * `usage.input_tokens` / `output_tokens`). The response itself is untouched.
 */
import type { ModelCallStat } from '@darkpatternhunter/agent';

export function timedFetch(
  base: typeof fetch,
  model: string,
  onCall: (stat: ModelCallStat) => void,
): typeof fetch {
  return async (input, init) => {
    const started = performance.now();
    try {
      const res = await base(input, init);
      const ms = Math.round(performance.now() - started);
      // Read usage from a copy without delaying the caller.
      void res
        .clone()
        .json()
        .then((body: { usage?: Record<string, number> }) => {
          const u = body?.usage ?? {};
          onCall({
            role: 'navigator',
            model,
            ms,
            ok: res.ok,
            promptTokens: u.prompt_tokens ?? u.input_tokens,
            completionTokens: u.completion_tokens ?? u.output_tokens,
          });
        })
        .catch(() => onCall({ role: 'navigator', model, ms, ok: res.ok }));
      return res;
    } catch (error) {
      onCall({ role: 'navigator', model, ms: Math.round(performance.now() - started), ok: false });
      throw error;
    }
  };
}
