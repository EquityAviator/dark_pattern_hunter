import { describe, expect, it } from 'vitest';
import type { DetectionMark } from '../src/inference-request.js';
import { buildMarksMessages, formatMarks, marksToRawDetections } from '../src/prompts/marks-prompt.js';
import { applyNoThink, EMPTY_THINK_PREFILL } from '../src/providers/openai-provider.js';

const marks: DetectionMark[] = [
  { id: 1, box: [10, 20, 100, 30], kind: 'checkbox', text: 'Add insurance Rs 199', states: ['checked'] },
  { id: 2, box: [200, 50, 80, 20], kind: 'timer', text: '09:59', states: ['countdown'] },
];

describe('marks prompt', () => {
  it('lists marks with kind, states and text', () => {
    expect(formatMarks(marks)).toBe('#1 checkbox [checked] "Add insurance Rs 199"\n#2 timer [countdown] "09:59"');
  });

  it('puts the screenshot and facts in the user turn', () => {
    const msgs = buildMarksMessages({ screenshot: 'data:image/jpeg;base64,AA', marks, taxonomy: [], witnessFacts: ['Already ticked: #1'] });
    expect(msgs).toHaveLength(2);
    const user = msgs[1].content as { type: string; text?: string }[];
    expect(user[0].text).toContain('Already ticked: #1');
    expect(user[1].type).toBe('image_url');
  });

  it('maps answers to the marks DOM boxes', () => {
    const raw = marksToRawDetections(
      { findings: [{ mark: 1, category: 'Preselection', evidence: 'checked', confidence: 0.9 }, { mark: '#2', category: 'FOMO / Urgency' }] },
      marks,
    );
    expect(raw[0].bbox).toEqual([10, 20, 100, 30]);
    expect(raw[0].location).toBe('mark #1 (checkbox)');
    expect(raw[1].bbox).toEqual([200, 50, 80, 20]);
  });

  it('keeps answers for unknown marks without a box and drops "none"', () => {
    const raw = marksToRawDetections({ findings: [{ mark: 9, category: 'Nagging' }, { mark: 1, category: 'none' }] }, marks);
    expect(raw).toHaveLength(1);
    expect(raw[0].bbox).toBeNull();
  });

  it('keeps one finding when a same-category box sits inside another', () => {
    const nested: DetectionMark[] = [
      { id: 24, box: [100, 100, 300, 30], kind: 'timer', text: 'Starts in 2 day(s) 01:09:37' },
      { id: 25, box: [250, 105, 80, 20], kind: 'timer', text: '01:09:37' },
    ];
    const raw = marksToRawDetections(
      { findings: [{ mark: 24, category: 'FOMO / Urgency' }, { mark: 25, category: 'FOMO / Urgency' }] },
      nested,
    );
    expect(raw).toHaveLength(1);
    expect(raw[0].location).toBe('mark #24 (timer)');
  });

  it('builds a verifier prompt from the claims only', () => {
    const msgs = buildMarksMessages({
      screenshot: 'data:image/jpeg;base64,AA',
      marks,
      taxonomy: [],
      claims: [{ mark: 1, category: 'Preselection', evidence: 'checked' }],
    });
    expect(msgs[0].content).toMatch(/Be strict/);
    const text = (msgs[1].content as { text?: string }[])[0].text ?? '';
    expect(text).toContain('#1 checkbox [checked] "Add insurance Rs 199" → claimed: Preselection');
    expect(text).not.toContain('#2');
  });

  it('accepts a bare array', () => {
    expect(marksToRawDetections([{ mark: 2, category: 'FOMO / Urgency' }], marks)).toHaveLength(1);
  });
});

describe('thinking off', () => {
  it('pre-fill closes the think block', () => {
    expect(EMPTY_THINK_PREFILL).toBe('<think>\n\n</think>\n\n');
  });
  it('still appends /no_think to the system prompt', () => {
    expect(applyNoThink([{ role: 'system', content: 'x' }])[0].content).toBe('x\n/no_think');
  });
});
