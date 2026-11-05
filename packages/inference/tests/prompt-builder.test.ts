import { describe, it, expect } from 'vitest';
import {
  DetectionPromptBuilder,
  buildViewportDetectionPrompt,
  buildDetectionMessages,
  DETECTION_PROMPT_ENGLISH,
  DETECTION_PROMPT_URDU,
  DATASET_DETECTION_PROMPT,
  DOM_ONLY_SYSTEM_PROMPT,
  buildDOMOnlyUserPrompt,
  buildLiveGuardUserPrompt,
  formatRagContextString,
  formatTemporalContextString,
  buildVerificationSystemPrompt,
  buildVerificationUserPrompt,
  formatTaxonomyLabels,
  formatTaxonomyList,
} from '../src/prompts/index.js';
import { buildPromptContext, wrapUntrustedContent } from '../src/security/prompt-context.js';
import { TAXONOMY_ENTRIES, DARK_PATTERN_TAXONOMY } from '@darkpatternhunter/domain';

const SAMPLE_SCREENSHOT = 'data:image/png;base64,iVBORw0KGgo=';
const SAMPLE_DOM = '<div class="product-card"><button>Buy now</button></div>';

describe('prompt-builder — prompt construction', () => {
  describe('formatTaxonomyLabels', () => {
    it('joins labels with newlines', () => {
      const result = formatTaxonomyLabels([{ label: 'A' }, { label: 'B' }]);
      expect(result).toBe('A\nB');
    });
  });

  describe('formatTaxonomyList', () => {
    it('formats entries as bullet list with definitions', () => {
      const result = formatTaxonomyList([
        { label: 'Nagging', definition: 'Repetitive popups.' },
      ]);
      expect(result).toBe('- Nagging: Repetitive popups.');
    });
  });

  describe('buildViewportDetectionPrompt', () => {
    it('includes the AUTO_LABELING_PROMPT body', () => {
      const prompt = buildViewportDetectionPrompt();
      // Key phrases from the AUTO_LABELING_PROMPT must be present.
      expect(prompt).toContain('CONTEXT ISOLATION (CRITICAL');
      expect(prompt).toContain('ONE SINGLE VIEWPORT SCREENSHOT');
      expect(prompt).toContain('CONFIDENCE CALIBRATION');
      expect(prompt).toContain('FALSE POSITIVE GUARDRAILS');
      expect(prompt).toContain('Maximum 5 patterns per screenshot');
      expect(prompt).toContain('OUTPUT FORMAT (JSON ONLY');
    });

    it('includes the full 18-category taxonomy', () => {
      const prompt = buildViewportDetectionPrompt();
      for (const label of DARK_PATTERN_TAXONOMY) {
        expect(prompt).toContain(label);
      }
    });
  });

  describe('DETECTION_PROMPT_ENGLISH', () => {
    it('contains the 18-category taxonomy', () => {
      for (const label of DARK_PATTERN_TAXONOMY) {
        expect(DETECTION_PROMPT_ENGLISH).toContain(label);
      }
    });

    it('contains the analysis instructions', () => {
      expect(DETECTION_PROMPT_ENGLISH).toContain('Analysis Instructions');
      expect(DETECTION_PROMPT_ENGLISH).toContain('bbox');
    });
  });

  describe('DETECTION_PROMPT_URDU', () => {
    it('contains the 18-category taxonomy labels', () => {
      for (const label of DARK_PATTERN_TAXONOMY) {
        expect(DETECTION_PROMPT_URDU).toContain(label);
      }
    });

    it('contains Urdu instructions', () => {
      expect(DETECTION_PROMPT_URDU).toContain('تجزیے کی ہدایات');
    });
  });

  describe('DATASET_DETECTION_PROMPT', () => {
    it('covers English + Urdu + Roman Urdu', () => {
      expect(DATASET_DETECTION_PROMPT).toContain('English + Urdu (Perso-Arabic) + Roman Urdu');
      expect(DATASET_DETECTION_PROMPT).toContain('Jaldi karein');
      expect(DATASET_DETECTION_PROMPT).toContain('Aakhri mauqa');
    });

    it('includes confidence threshold rule', () => {
      expect(DATASET_DETECTION_PROMPT).toContain('confidence > 0.7');
    });
  });

  describe('DOM_ONLY_SYSTEM_PROMPT and buildDOMOnlyUserPrompt', () => {
    it('system prompt states no screenshots available', () => {
      expect(DOM_ONLY_SYSTEM_PROMPT).toContain('do NOT have access to screenshots');
      expect(DOM_ONLY_SYSTEM_PROMPT).toContain('Return ONLY valid JSON');
    });

    it('user prompt includes DOM excerpt and taxonomy', () => {
      const userPrompt = buildDOMOnlyUserPrompt('<div>sample</div>', 'https://example.com');
      expect(userPrompt).toContain('URL: https://example.com');
      expect(userPrompt).toContain('<div>sample</div>');
      // Taxonomy labels comma-separated.
      for (const label of DARK_PATTERN_TAXONOMY) {
        expect(userPrompt).toContain(label);
      }
      // Confidence threshold.
      expect(userPrompt).toContain('confidence > 0.65');
    });

    it('truncates DOM to 6000 chars', () => {
      const longDom = '<div>' + 'x'.repeat(10000) + '</div>';
      const userPrompt = buildDOMOnlyUserPrompt(longDom);
      expect(userPrompt.length).toBeLessThan(longDom.length + 5000);
    });
  });

  describe('buildLiveGuardUserPrompt and context formatters', () => {
    it('user prompt includes URL and viewport label', () => {
      const result = buildLiveGuardUserPrompt(
        'https://example.com',
        'Header',
        '',
        '',
      );
      expect(result).toContain('URL: https://example.com');
      expect(result).toContain('Viewport Label: Header');
      expect(result).toContain('FLOW-BASED DETECTION RULES');
    });

    it('user prompt includes RAG context when provided', () => {
      const rag = formatRagContextString([
        { url: 'https://a.com', detected_patterns: [{ type: 'Sneaking' }], dom_text: 'price' },
      ]);
      const result = buildLiveGuardUserPrompt(
        'https://example.com',
        'Header',
        rag,
        '',
      );
      expect(result).toContain('RETRIEVED SESSION CONTEXT (RAG)');
      expect(result).toContain('https://a.com');
    });

    it('user prompt includes temporal context when provided', () => {
      const temporal = formatTemporalContextString('Timer ticking: 5 minutes');
      const result = buildLiveGuardUserPrompt(
        'https://example.com',
        'Header',
        '',
        temporal,
      );
      expect(result).toContain('TEMPORAL OBSERVER CONTEXT');
      expect(result).toContain('Timer ticking: 5 minutes');
    });

    it('returns empty string for empty RAG context', () => {
      expect(formatRagContextString([])).toBe('');
    });

    it('returns empty string for default temporal context', () => {
      expect(formatTemporalContextString('No temporal anomalies detected.')).toBe('');
      expect(formatTemporalContextString('')).toBe('');
    });
  });

  describe('buildVerificationSystemPrompt and buildVerificationUserPrompt', () => {
    it('system prompt requires JSON verdict', () => {
      const sys = buildVerificationSystemPrompt();
      expect(sys).toContain('confirmed');
      expect(sys).toContain('reason');
      expect(sys).toContain('adjustedConfidence');
      expect(sys).toContain('Return ONLY valid JSON');
    });

    it('user prompt includes claimed category, bbox, evidence', () => {
      const user = buildVerificationUserPrompt(
        'Nagging' as never,
        { x: 100, y: 200, width: 300, height: 400 },
        'Popup with no close button',
        1920,
        1080,
      );
      expect(user).toContain('Category: Nagging');
      expect(user).toContain('[100, 200, 300, 400]');
      expect(user).toContain('Popup with no close button');
      expect(user).toContain('1920x1080');
    });
  });

  describe('DetectionPromptBuilder', () => {
    const ctx = buildPromptContext({
      trusted: {
        taxonomy: TAXONOMY_ENTRIES,
        language: 'english',
        viewportIndex: 0,
        viewportLabel: 'Top of page',
        url: 'https://example.com',
        pageTitle: 'Example',
      },
      untrusted: {
        screenshot: SAMPLE_SCREENSHOT,
        sanitizedDom: SAMPLE_DOM,
      },
    });

    it('viewport variant produces system + user messages with image', () => {
      const builder = new DetectionPromptBuilder('viewport');
      const messages = builder.build(ctx);
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      expect(messages[1].role).toBe('user');
      // User message has array content with text + image_url.
      const userContent = messages[1].content;
      expect(Array.isArray(userContent)).toBe(true);
      if (Array.isArray(userContent)) {
        const parts = userContent as ReadonlyArray<{ type: string }>;
        const types = parts.map((p) => p.type);
        expect(types).toContain('text');
        expect(types).toContain('image_url');
      }
    });

    it('dom-only variant produces system + user messages with no image', () => {
      const builder = new DetectionPromptBuilder('dom-only');
      const messages = builder.build(ctx);
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      expect(messages[0].content).toBe(DOM_ONLY_SYSTEM_PROMPT);
      // User message is a wrapped string (no image).
      expect(typeof messages[1].content).toBe('string');
    });

    it('dataset variant produces system + user with image', () => {
      const builder = new DetectionPromptBuilder('dataset');
      const messages = builder.build(ctx);
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      expect(messages[0].content).toBe(DATASET_DETECTION_PROMPT);
      // User has both text and image_url.
      const userContent = messages[1].content;
      expect(Array.isArray(userContent)).toBe(true);
    });

    it('live-guard variant uses English prompt for English language', () => {
      const builder = new DetectionPromptBuilder('live-guard');
      const messages = builder.build(ctx);
      expect(messages[0].content).toBe(DETECTION_PROMPT_ENGLISH);
    });

    it('live-guard variant uses Urdu prompt for Urdu language', () => {
      const urduCtx = buildPromptContext({
        trusted: { ...ctx.trusted, language: 'urdu' },
        untrusted: ctx.untrusted,
      });
      const builder = new DetectionPromptBuilder('live-guard');
      const messages = builder.build(urduCtx);
      expect(messages[0].content).toBe(DETECTION_PROMPT_URDU);
    });

    it('verification variant produces system + user with image', () => {
      const verifyCtx = buildPromptContext({
        trusted: ctx.trusted,
        untrusted: {
          screenshot: SAMPLE_SCREENSHOT,
          claimedCategory: 'Nagging',
          claimedBbox: { x: 10, y: 20, width: 30, height: 40 },
          quotedText: 'Popup with no close button',
          sanitizedDom: SAMPLE_DOM,
        },
      });
      const builder = new DetectionPromptBuilder('verification');
      const messages = builder.build(verifyCtx);
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      const sysContent = messages[0].content as string;
      expect(sysContent).toContain('verification judge');
      const userContent = messages[1].content;
      expect(Array.isArray(userContent)).toBe(true);
    });
  });

  describe('buildDetectionMessages (convenience)', () => {
    it('dispatches to the correct variant', () => {
      const ctx = buildPromptContext({
        trusted: {
          taxonomy: TAXONOMY_ENTRIES,
          language: 'english',
          viewportIndex: 0,
        },
        untrusted: { screenshot: SAMPLE_SCREENSHOT, sanitizedDom: SAMPLE_DOM },
      });
      const messages = buildDetectionMessages('viewport', ctx);
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
    });
  });

  describe('wrapUntrustedContent', () => {
    it('wraps DOM content in <untrusted_content> delimiters', () => {
      const wrapped = wrapUntrustedContent('DOM text');
      expect(wrapped).toBe('<untrusted_content>\nDOM text\n</untrusted_content>');
    });
  });
});

describe('journey variant (Phase 4)', () => {
  const ctx = buildPromptContext({
    trusted: {
      taxonomy: TAXONOMY_ENTRIES,
      language: 'english',
      viewportIndex: 0,
      journey: { flow: 'J1 · Purchase funnel', stage: 'checkout', stepNumber: 5, stepCount: 7 },
    },
    untrusted: {
      screenshot: SAMPLE_SCREENSHOT,
      sanitizedDom: 'Order Summary Delivery Fee Rs. 210',
      journeyFacts: ['Ticked by default on this page: "Add device protection"', 'Fee first shown here: Delivery Fee Rs. 210'],
    },
  });
  const messages = buildDetectionMessages('journey', ctx);
  const system = messages[0].content as string;
  const user = (messages[1].content as { type: string; text?: string }[])[0].text!;

  it('swaps context isolation for journey context and keeps the schema and taxonomy', () => {
    expect(system).toContain('JOURNEY CONTEXT');
    expect(system).not.toContain('CONTEXT ISOLATION');
    expect(system).toContain('BOUNDING BOX RULES');
    expect(system).toContain('Preselection');
    expect(system).toContain('Forced Action');
  });

  it('states the flow position and wraps the measured facts as untrusted', () => {
    expect(user).toContain('step 5 of 7, stage: checkout (J1 · Purchase funnel)');
    expect(user).toMatch(/<untrusted_content>\n- Ticked by default on this page/);
    expect(user).toContain('Delivery Fee Rs. 210');
  });

  it('says so when a page has no facts', () => {
    const bare = buildDetectionMessages('journey', buildPromptContext({ trusted: ctx.trusted, untrusted: { screenshot: SAMPLE_SCREENSHOT } }));
    expect((bare[1].content as { text?: string }[])[0].text).toContain('(none for this page)');
  });
});
