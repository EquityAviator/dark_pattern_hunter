/**
 * Fit vision requests to the model's context window, the same way for every
 * caller (journey post-processing, single-page analysis, collection queue).
 *
 * A local reasoning model on a 6K–8K window has to fit the prompt (taxonomy,
 * screenshot, page text) and its whole reasoning in that window. With the full
 * page DOM and a full-size screenshot the prompt alone took ~5.2K of 8K, so the
 * model ran out while still thinking (finish_reason "length", empty answer).
 * On compact windows this module:
 *   - sends the page's visible text, cut to DOM_CHARS_COMPACT, not raw HTML;
 *   - re-encodes the screenshot so its long side is at most MAX_IMAGE_SIDE_COMPACT
 *     and maps the boxes back to the capture's pixels;
 *   - asks through the thinking cascade (`detectKeepingThinking`): full taxonomy,
 *     then three category batches with thinking still on, thinking off only for
 *     a batch that still runs out.
 * A viewport that still fails is skipped and reported instead of failing the
 * whole page; if every viewport fails, the first error is raised.
 */
import {
  COMPACT_CONTEXT_TOKENS,
  effectiveContextTokens,
} from '@darkpatternhunter/agent';
import type { DPHModelConfig } from '@darkpatternhunter/configuration';
import {
  type DetectionInferenceService,
  type DetectionRequest,
  type DetectionResponse,
  type ValidatedDetection,
  detectKeepingThinking,
  fetchContextTokens,
} from '@darkpatternhunter/inference';

/** Page text sent beside a screenshot on compact (≤12K) context windows. */
export const DOM_CHARS_COMPACT = 1200;
/** Long side of the screenshot sent on compact windows (~0.75K image tokens). */
export const MAX_IMAGE_SIDE_COMPACT = 1024;

/**
 * Re-encode a capture so its long side is at most `maxSide` px (JPEG).
 * Vision models bill images by area (Qwen-VL: one token per 28×28 px), so a
 * 1920×1080 capture costs ~2.6K tokens and a 1024×576 one ~0.75K.
 * Accepts raw base64 PNG or a data URL.
 */
export async function fitImage(
  image: string,
  width: number,
  height: number,
  maxSide: number,
): Promise<{ dataUrl: string; width: number; height: number; scale: number }> {
  const dataUrl = image.startsWith('data:')
    ? image
    : `data:image/png;base64,${image}`;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  if (
    !(scale < 1) ||
    !width ||
    !height ||
    typeof OffscreenCanvas === 'undefined'
  ) {
    return { dataUrl, width, height, scale: 1 };
  }
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  const bytes = new Uint8Array(await out.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return {
    dataUrl: `data:image/jpeg;base64,${btoa(binary)}`,
    width: w,
    height: h,
    scale,
  };
}

/** Visible text of an HTML fragment, whitespace collapsed (far fewer tokens than markup). */
export function pageTextFromHtml(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(
      /<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi,
      '\n',
    )
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** True when the model's window is small enough that requests must be trimmed. */
export async function isCompactContext(
  model: DPHModelConfig,
): Promise<boolean> {
  const discovered = await fetchContextTokens(model).catch(() => undefined);
  return effectiveContextTokens(model, discovered) <= COMPACT_CONTEXT_TOKENS;
}

export interface BudgetReport {
  /** Viewports analysed. */
  readonly viewports: number;
  /** Viewports that needed the three category batches. */
  readonly batchedViewports: number;
  /** Batches answered with thinking off (last resort). */
  readonly noThinkBatches: number;
  /** Viewports that could not be analysed, with the reason. */
  readonly failed: readonly string[];
  /** Whether requests were trimmed for a compact window. */
  readonly compact: boolean;
  /** Verifier passes run, and findings they rejected. */
  readonly verifierCalls: number;
  readonly verifierRejected: number;
}

/**
 * Wrap a detection service so every `detect` call fits the context window and
 * survives a reasoning model running out of room. `verify` passes through.
 * `isFatal(error)` errors (e.g. "model does not accept images") are rethrown so
 * the caller's own fallback still works.
 */
export async function createBudgetedDetectionService(
  inner: DetectionInferenceService,
  model: DPHModelConfig,
  options: {
    readonly onNote?: (message: string) => void;
    readonly isFatal?: (error: unknown) => boolean;
  } = {},
): Promise<{
  service: DetectionInferenceService;
  report: () => BudgetReport;
  firstError: () => unknown;
}> {
  const compact = await isCompactContext(model);
  let viewports = 0;
  let batchedViewports = 0;
  let noThinkBatches = 0;
  let verifierCalls = 0;
  let verifierRejected = 0;
  const failed: string[] = [];
  let firstError: unknown;

  const service: DetectionInferenceService = {
    verify: (request) => inner.verify(request),
    async detect(request: DetectionRequest): Promise<DetectionResponse> {
      viewports++;
      const label = `Viewport ${request.viewportIndex + 1}`;
      const started = Date.now();
      let scale = 1;
      let req = request;
      if (compact) {
        const image = await fitImage(
          request.screenshot,
          request.imageWidth ?? 0,
          request.imageHeight ?? 0,
          MAX_IMAGE_SIDE_COMPACT,
        );
        scale = image.scale;
        req = {
          ...request,
          screenshot: image.dataUrl,
          imageWidth: image.width,
          imageHeight: image.height,
          // Set-of-Mark boxes follow the image down; answers are scaled back up below.
          marks: request.marks?.map((m) => ({
            ...m,
            box: m.box.map((v) => Math.round(v * image.scale)) as unknown as typeof m.box,
          })),
          dom: request.dom
            ? pageTextFromHtml(request.dom).slice(0, DOM_CHARS_COMPACT)
            : request.dom,
        };
      }
      try {
        const result = await detectKeepingThinking(inner, req);
        if (result.mode === 'batched') {
          batchedViewports++;
          options.onNote?.(
            `  ${label}: reasoning ran long — answered in category batches`,
          );
        }
        noThinkBatches += result.noThinkBatches;
        for (const f of result.failedBatches)
          options.onNote?.(`  ${label}: a category batch failed — ${f}`);
        const verified = await verifyMarks(inner, req, result.detections, (n) => {
          verifierCalls++;
          verifierRejected += n;
          if (n) options.onNote?.(`  ${label}: verifier rejected ${n} finding(s)`);
        });
        const k = 1 / scale;
        return {
          detections:
            scale === 1
              ? verified
              : verified.map((d) => ({
                  ...d,
                  bbox: {
                    ...d.bbox,
                    x: d.bbox.x * k,
                    y: d.bbox.y * k,
                    width: d.bbox.width * k,
                    height: d.bbox.height * k,
                  },
                })),
          raw: {},
          usage: {
            promptTokens: result.usage.promptTokens,
            completionTokens: result.usage.completionTokens,
            totalTokens:
              result.usage.promptTokens + result.usage.completionTokens,
            latencyMs: Date.now() - started,
            modelName: model.modelName,
            provider: model.provider,
          },
          viewportIndex: request.viewportIndex,
        };
      } catch (error) {
        if (options.isFatal?.(error)) throw error;
        firstError ??= error;
        const reason = error instanceof Error ? error.message : String(error);
        failed.push(`${label}: ${reason}`);
        options.onNote?.(`  ${label} skipped — ${reason}`);
        return {
          detections: [],
          raw: {},
          usage: {
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            latencyMs: Date.now() - started,
            modelName: model.modelName,
            provider: model.provider,
          },
          viewportIndex: request.viewportIndex,
        };
      }
    },
  };

  return {
    service,
    report: () => ({
      viewports,
      batchedViewports,
      noThinkBatches,
      verifierCalls,
      verifierRejected,
      failed: [...failed],
      compact,
    }),
    firstError: () => firstError,
  };
}

/** Mark number from a marks-variant location ("mark #12 (button)"). */
function markIdOf(d: ValidatedDetection): number | undefined {
  const m = /mark #(\d+)/.exec(d.location ?? '');
  return m ? Number(m[1]) : undefined;
}

/**
 * Verifier pass for Set-of-Mark findings: one short call (thinking off) that
 * re-checks only the flagged marks and keeps the claims that hold up. Other
 * requests, empty results, and verifier failures pass through unchanged.
 */
async function verifyMarks(
  inner: DetectionInferenceService,
  req: DetectionRequest,
  detections: readonly ValidatedDetection[],
  onDone: (rejected: number) => void,
): Promise<readonly ValidatedDetection[]> {
  if (req.promptVariant !== 'marks' || !req.marks?.length || !detections.length) return detections;
  const claims = detections
    .map((d) => ({ mark: markIdOf(d), category: d.category as string, evidence: d.evidence }))
    .filter((c): c is { mark: number; category: string; evidence: string } => c.mark !== undefined);
  if (!claims.length) return detections;
  try {
    const res = await inner.detect({ ...req, markClaims: claims, thinking: 'off', thinkingFallback: 'none' });
    // Findings without a mark (no box) were not re-checked: keep them.
    const kept = [...res.detections, ...detections.filter((d) => markIdOf(d) === undefined)];
    onDone(Math.max(0, detections.length - kept.length));
    return kept;
  } catch {
    onDone(0);
    return detections;
  }
}
