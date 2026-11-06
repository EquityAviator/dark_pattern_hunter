/**
 * @darkpatternhunter/dataset — release package input types.
 *
 * The release builder is independent of where data is stored: the extension
 * turns its Dataset Collection entries into these plain inputs (one per
 * screenshot), and the builder writes the release files.
 */

/** Where a label came from. */
export type LabelSource = 'human' | 'instrument' | 'vision';

export interface ReleaseLabelInput {
  /** Category as stored (normalised to taxonomy 2.0 by the builder). */
  category: string;
  /** `[x, y, width, height]` in this image's pixels. */
  bbox: [number, number, number, number];
  source: LabelSource;
  /**
   * How the label is backed: an instrument finding (`proven` / `likely`), or a
   * vision detection's evidence-check status (`proven`, `grounded`, `claim`).
   * Human labels are `human-verified`.
   */
  verification?: string;
  /** The instrument or test that set `verification` (e.g. `consent-defaults`). */
  test?: string;
  confidence?: number;
  severity?: string;
  description?: string;
  evidence?: string;
  location?: string;
  model?: string;
}

/** The journey context of an image (Journey-mode entries). */
export interface ReleaseJourneyInput {
  journeyId: string;
  scriptId: string;
  stepIndex: number;
  stepCount: number;
  milestones: string[];
  /** The agent's actions up to this page. */
  path: string[];
  ledger?: unknown;
  /** Multi-page findings concluded on this page (no single box). */
  flowFindings: {
    id: string;
    category: string;
    instrument: string;
    strength: string;
    title: string;
    explanation?: string;
    evidence: { stepIndex: number; url: string; text: string }[];
  }[];
}

/** One screenshot = one training image. */
export interface ReleaseImageInput {
  /** Dataset entry this image belongs to. */
  entryId: string;
  /** Index of the image within its entry (viewport number). */
  viewportIndex: number;
  url: string;
  /** Capture time (ms since epoch). */
  capturedAt: number;
  /** `data:image/png;base64,…` or `data:image/jpeg;base64,…`. */
  dataUrl: string;
  width: number;
  height: number;
  scrollY?: number;
  devicePixelRatio?: number;
  stepLabel?: string;
  /** Visible page text (for the page language). */
  pageText?: string;
  siteName?: string;
  labels: ReleaseLabelInput[];
  /** Labels a reviewer rejected on this image (kept as known negatives, counted only). */
  rejectedLabels?: number;
  /** A person reviewed this image's labels. */
  reviewed: boolean;
  journey?: ReleaseJourneyInput;
}

export interface ReleaseOptions {
  /** Dataset version, e.g. `1.0.0`. */
  version: string;
  name?: string;
  /** Keep images with no labels (same-site negatives, so precision can be measured). Default true. */
  includeNegatives?: boolean;
  /** Only human-reviewed images. Default false (all, with each label's source). */
  reviewedOnly?: boolean;
  /** Labels below this confidence are dropped (human labels are always kept). Default 0.5. */
  minConfidence?: number;
  /** Image share per split, by domain (no domain is in two splits). Default 0.7 / 0.15 / 0.15. */
  splitRatios?: { train: number; val: number; test: number };
  /** Hosts left out (the evaluation lab is synthetic). Default: *.localhost, localhost, 127.0.0.1. */
  excludeHosts?: RegExp;
  /** Map a stored category to a taxonomy 2.0 label, or null to drop it. */
  normalise?: (category: string) => string | null;
  /** Release date (ISO); default now. */
  date?: string;
}

export interface ReleaseFile {
  path: string;
  /** Text files are strings, images are bytes. */
  data: string | Uint8Array;
}

export interface ReleaseStats {
  images: number;
  annotations: number;
  negatives: number;
  reviewedImages: number;
  journeys: number;
  crossStepPatterns: number;
  domains: number;
  perCategory: Record<string, number>;
  perSource: Record<string, number>;
  perVerification: Record<string, number>;
  perLanguage: Record<string, number>;
  perSplit: Record<string, { images: number; annotations: number; domains: number }>;
  droppedLabels: { unknownCategory: number; lowConfidence: number; badBox: number };
  excludedImages: number;
}
