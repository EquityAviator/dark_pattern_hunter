/**
 * Contract between `DatasetCollection` (which owns all dataset state and
 * handlers) and its presentational sections. Sections never talk to storage
 * directly: every action goes through these handlers, unchanged from the
 * pre-redesign screen.
 */
import type { AIReadyState } from '../../../hooks/useGlobalAIConfig';
import type {
  DatasetEntry,
  VerifiedLabel,
  getEffectivePatterns,
} from '../../../utils/datasetDB';

export type DatasetSection =
  | 'overview'
  | 'collect'
  | 'review'
  | 'exports'
  | 'research';

export type EffectivePattern = ReturnType<typeof getEffectivePatterns>[number];

export interface DatasetStatistics {
  readonly totalEntries: number;
  readonly totalPatterns: number;
  readonly prevalenceRate: number;
  readonly pakistaniSitesScanned: number;
  readonly categoryBreakdown: Record<string, number>;
}

/** Shown in the navigation (review badge). */
export interface DatasetSummary {
  readonly entries: number;
  readonly toReview: number;
}

export interface CrawlProgress {
  readonly discovered: number;
  readonly visited: number;
  readonly queue: number;
  readonly currentUrl: string;
}

export interface BatchProgress {
  readonly current: number;
  readonly total: number;
  readonly url: string;
  readonly status: string;
}

export interface DatasetViewModel {
  readonly entries: DatasetEntry[];
  readonly patternsOf: (entry: DatasetEntry) => EffectivePattern[];
  readonly statistics: DatasetStatistics;
  readonly readyState: AIReadyState;
  readonly filterPattern: string;
  readonly setFilterPattern: (value: string) => void;

  // Collection
  readonly analyzing: boolean;
  readonly analyzeCurrentPage: () => void;
  readonly handleBatchProcess: () => void;
  readonly handleAutoDiscoverLinks: () => void;
  readonly isProcessingQueue: boolean;
  readonly isRecursiveCrawling: boolean;
  readonly crawlProgress: CrawlProgress | null;
  readonly stopCrawl: () => void;
  readonly progress: BatchProgress | null;
  readonly reloadEntries: () => void;

  // Review
  readonly reviewEntryId: string | null;
  readonly openReview: (entry: DatasetEntry) => void;
  readonly saveVerifiedLabels: (
    entry: DatasetEntry,
    labels: VerifiedLabel[],
  ) => Promise<void>;
  readonly deleteEntry: (id: string) => Promise<void>;

  // Exports
  readonly exportingBundle: boolean;
  readonly exports: {
    readonly trainingJson: () => void;
    readonly fullJson: () => void;
    readonly textJsonl: () => void;
    readonly bundleZip: () => void;
    readonly uiTars: () => void;
    readonly coco: () => void;
    readonly yolo: () => void;
    readonly annotatedImages: () => void;
    readonly release: () => void;
  };
  readonly clearAll: () => void;

  readonly navigate: (section: DatasetSection) => void;
  readonly openSettings?: () => void;
}

/** Entry review state from its stored fields. */
export function reviewStatus(
  entry: DatasetEntry,
): 'verified' | 'pending' | 'clean' {
  if (entry.status === 'verified') return 'verified';
  const hasLabels =
    (entry.auto_labels?.length ?? 0) > 0 || (entry.patterns?.length ?? 0) > 0;
  return hasLabels ? 'pending' : 'clean';
}

/** Highest confidence among an entry's patterns, 0–1 (undefined if none report one). */
export function topConfidence(
  patterns: EffectivePattern[],
): number | undefined {
  const c = patterns
    .map((p) => p.confidence)
    .filter((v): v is number => typeof v === 'number');
  return c.length ? Math.max(...c) : undefined;
}

export function severityTone(
  severity?: string,
): 'rose' | 'amber' | 'blue' | 'green' {
  switch ((severity ?? '').toLowerCase()) {
    case 'critical':
    case 'high':
      return 'rose';
    case 'medium':
      return 'amber';
    case 'low':
      return 'blue';
    default:
      return 'green';
  }
}

export function relativeTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}
