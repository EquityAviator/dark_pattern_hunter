import { describe, it, expect } from 'vitest';
import { createScanSession } from '../src/scan/index.js';

describe('scan-session', () => {
  it('creates a session with id, tabId, url', () => {
    const session = createScanSession(123, 'https://example.com');
    expect(session.tabId).toBe(123);
    expect(session.url).toBe('https://example.com');
    expect(session.id).toContain('123-');
    expect(session.id.length).toBeGreaterThan(5);
  });

  it('session starts with empty arrays and not completed', () => {
    const session = createScanSession(1, 'https://example.com');
    expect(session.viewportCaptures).toEqual([]);
    expect(session.detections).toEqual([]);
    expect(session.interactionCandidates).toEqual([]);
    expect(session.visitedInteractions).toEqual([]);
    expect(session.reasoningLog).toEqual([]);
    expect(session.completed).toBe(false);
    expect(session.usedVision).toBe(true);
  });

  it('session has ISO 8601 startedAt', () => {
    const session = createScanSession(1, 'https://example.com');
    expect(session.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('two sessions created in sequence have different ids', async () => {
    const a = createScanSession(1, 'https://example.com');
    await new Promise((r) => setTimeout(r, 5));
    const b = createScanSession(1, 'https://example.com');
    expect(a.id).not.toBe(b.id);
  });
});
