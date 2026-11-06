/**
 * Dataset Collection → release package (Phase 6).
 *
 * Turns stored entries into one input per screenshot for the release builder
 * (`buildRelease`, @darkpatternhunter/dataset) and zips the result. Labels per
 * screenshot:
 *   - reviewed entries: the labels a person accepted (`human`);
 *   - otherwise the automatic labels: instrument findings boxed from the page
 *     (`instrument`) and vision detections (`vision`, with their evidence-check
 *     status).
 */
import { type ReleaseImageInput, type ReleaseLabelInput, type ReleaseOptions, buildRelease } from '@darkpatternhunter/dataset';
import { normalizeCategory } from '@darkpatternhunter/detection';
import JSZip from 'jszip';

import { getImageDimensions } from './coordinateUtils';
import type { AutoLabel, DarkPattern, DatasetEntry, VerifiedLabel } from './datasetDB';

function fromVerified(l: VerifiedLabel): ReleaseLabelInput {
  return {
    category: l.category,
    bbox: l.bbox,
    source: 'human',
    description: l.description,
    evidence: l.evidence,
    location: l.location,
  };
}

function fromAuto(l: AutoLabel): ReleaseLabelInput {
  const instrument = l.verification === 'instrument' || l.model === 'dph-journey-instruments';
  return {
    category: l.category,
    bbox: l.bbox,
    source: instrument ? 'instrument' : 'vision',
    // Journey instrument labels: confidence 0.95 = proven finding, 0.75 = likely.
    verification: instrument ? (l.confidence >= 0.9 ? 'proven' : 'likely') : (l.verification ?? 'claim'),
    confidence: l.confidence,
    severity: l.severity,
    description: l.description,
    evidence: l.evidence,
    location: l.location,
    model: l.model,
  };
}

function fromLegacy(p: DarkPattern): ReleaseLabelInput | null {
  if (!p.bbox) return null;
  return {
    category: p.type,
    bbox: p.bbox,
    source: 'vision',
    verification: 'claim',
    confidence: p.confidence ?? 0.5,
    severity: p.severity,
    description: p.description,
    evidence: p.evidence,
    location: p.location,
  };
}

async function size(dataUrl: string, fallback: { width: number; height: number }) {
  try {
    return await getImageDimensions(dataUrl);
  } catch {
    return fallback;
  }
}

/** One release input per stored screenshot. */
export async function entriesToReleaseInputs(entries: readonly DatasetEntry[]): Promise<ReleaseImageInput[]> {
  const out: ReleaseImageInput[] = [];
  for (const e of entries) {
    const accepted = (e.verified_labels ?? []).filter((v) => v.verified);
    const rejected = (e.verified_labels ?? []).filter((v) => !v.verified);
    const reviewed = e.status === 'verified' || (e.verified_labels?.length ?? 0) > 0;
    const journey = e.journey
      ? {
          journeyId: e.journey.journeyId,
          scriptId: e.journey.scriptId,
          stepIndex: e.journey.stepIndex,
          stepCount: e.journey.stepCount,
          milestones: e.journey.milestones,
          path: e.journey.path,
          ledger: e.journey.ledger,
          flowFindings: e.journey.flowFindings.map((f) => ({ ...f, category: String(f.category) })),
        }
      : undefined;
    const base = {
      entryId: e.id,
      url: e.url,
      capturedAt: e.timestamp,
      pageText: e.dom,
      siteName: e.metadata?.researchContext?.siteName,
      reviewed,
      journey,
    };
    const shots = e.viewport_screenshots ?? [];
    if (shots.length) {
      for (const [v, vp] of shots.entries()) {
        const onShot = <T extends { viewportIndex?: number }>(l: T) => (l.viewportIndex ?? 0) === v;
        const auto = vp.patterns?.length ? vp.patterns : (e.auto_labels ?? []).filter(onShot);
        const labels = reviewed ? accepted.filter(onShot).map(fromVerified) : auto.map(fromAuto);
        const dims = await size(vp.screenshot, {
          width: Math.round(vp.viewportWidth * (vp.devicePixelRatio || 1)),
          height: Math.round(vp.viewportHeight * (vp.devicePixelRatio || 1)),
        });
        out.push({
          ...base,
          viewportIndex: v,
          dataUrl: vp.screenshot,
          ...dims,
          scrollY: vp.scrollY,
          devicePixelRatio: vp.devicePixelRatio,
          stepLabel: vp.stepLabel,
          labels,
          rejectedLabels: rejected.filter(onShot).length,
        });
      }
    } else if (e.screenshot) {
      const labels = reviewed
        ? accepted.map(fromVerified)
        : e.auto_labels?.length
          ? e.auto_labels.map(fromAuto)
          : (e.patterns ?? []).map(fromLegacy).filter((l): l is ReleaseLabelInput => !!l);
      const dims = await size(e.screenshot, e.metadata?.viewport ?? { width: 0, height: 0 });
      out.push({ ...base, viewportIndex: 0, dataUrl: e.screenshot, ...dims, labels, rejectedLabels: rejected.length });
    }
  }
  return out;
}

/** Build the release from Dataset Collection entries and zip it. */
export async function buildReleaseZip(
  entries: readonly DatasetEntry[],
  options: Omit<ReleaseOptions, 'normalise'>,
): Promise<{ blob: Blob; stats: ReturnType<typeof buildRelease>['stats'] }> {
  const inputs = await entriesToReleaseInputs(entries);
  const { files, stats } = buildRelease(inputs, { ...options, normalise: (c) => normalizeCategory(c) });
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.data);
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), stats };
}
