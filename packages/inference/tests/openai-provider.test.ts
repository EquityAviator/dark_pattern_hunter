import { describe, it, expect } from 'vitest';
import { applyNoThink } from '../src/providers/openai-provider.js';
import type { ProviderMessage } from '../src/providers/provider.js';

describe('applyNoThink — reasoning-model soft switch', () => {
  it('appends /no_think to the first system message only', () => {
    const messages: ProviderMessage[] = [
      { role: 'system', content: 'You are a detection expert.' },
      { role: 'user', content: 'analyze this page' },
      { role: 'system', content: 'second system message' },
    ];
    const out = applyNoThink(messages);
    expect(out[0].content).toBe('You are a detection expert.\n/no_think');
    expect(out[1].content).toBe('analyze this page');
    expect(out[2].content).toBe('second system message');
  });

  it('leaves non-string (multimodal) system content untouched', () => {
    const messages: ProviderMessage[] = [
      { role: 'system', content: [{ type: 'text', text: 'parts' }] },
    ];
    const out = applyNoThink(messages);
    expect(out[0].content).toEqual([{ type: 'text', text: 'parts' }]);
  });

  it('is a no-op when there is no system message', () => {
    const messages: ProviderMessage[] = [{ role: 'user', content: 'hi' }];
    const out = applyNoThink(messages);
    expect(out[0].content).toBe('hi');
  });
});
