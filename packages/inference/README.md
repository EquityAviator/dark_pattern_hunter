# @darkpatternhunter/inference

Dark Pattern Hunter AI inference layer — the DPH-native replacement for the inherited
Midscene `callAI()` dispatcher.

## Purpose

Provides a detection-oriented AI inference service with:

- **`DetectionInferenceService`** — high-level interface with `detect()` and `verify()`
  methods, replacing the generic `callAI()` dispatcher.
- **9 provider implementations** — OpenAI, Anthropic, OpenRouter, Azure, Gemini (via
  OpenAI-compatible endpoint), Qwen (via OpenAI-compatible), LM Studio, UI-TARS (via
  vLLM), and vLLM itself. The last five reuse the OpenAI provider with custom baseURL.
- **Prompt builders** — bilingual EN/UR detection prompt, research-grade viewport
  detection prompt (with context isolation), DOM-only fallback, dataset collection
  (EN + UR + Roman UR), Live Guard (RAG + temporal + flow rules), and second-pass
  verification.
- **Response parser & bbox normalizer** — preserves the legacy `safeParseJson` /
  `extractJSONFromCodeBlock` / `preprocessDoubaoBboxJson` / `adaptBbox` logic
  verbatim (with equivalence tests).
- **Context sanitizer** (new, no legacy equivalent) — DOM sanitization (strips
  `<script>`, event handlers, `data-*`), PII redaction (email, phone, credit card,
  JWT/session tokens), and prompt-injection defenses (untrusted-content wrapping).

## Public API

```ts
import {
  createInferenceService,
  type DetectionRequest,
  type DetectionResponse,
  type VerificationRequest,
  type VerificationResponse,
} from '@darkpatternhunter/inference';

const service = createInferenceService(modelConfig);
const response: DetectionResponse = await service.detect({
  screenshot,            // base64 data URL
  dom,                   // sanitized HTML
  viewportIndex: 0,
  imageWidth: 1920,
  imageHeight: 1080,
  language: 'english',
  taxonomy,
  scanSessionId: '...',
});
```

## Migration

This package replaces:

- `packages/core/src/ai-model/service-caller/index.ts` (619 lines, generic `callAI()`)
- `packages/core/src/ai-model/common.ts` (VL-mode bbox adaptation)
- `packages/core/src/ai-model/service-caller/lm-studio-discovery.ts`
- `apps/chrome-extension/src/utils/autoLabeling.ts` (VLM call half — NMS/cap moves
  to `@darkpatternhunter/detection`)
- `apps/chrome-extension/src/utils/analysisEngine.ts` (prompt + callAI usage)
- `apps/chrome-extension/src/utils/rateLimiter.ts` (provider-aware rate limiting)

Behavioral equivalence is verified by unit tests for `bbox-normalizer`,
`response-parser`, `context-sanitizer`, `prompt-builder`, `rate-limiter`, and an
end-to-end `inference-service` test with mocked providers.

## License

MIT.
