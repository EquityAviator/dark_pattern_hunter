# @darkpatternhunter/domain

Canonical Dark Pattern Hunter domain model.

This package contains the **single source of truth** for:

- **Taxonomy** — the 18 dark pattern categories, their definitions, counter-measures, detection hints, and the alternate-label map.
- **Bounding box types** — `BoundingBox`, `NormalizedBoundingBox`, `TwoCornerBox`, with explicit constructors for each VLM's output format.
- **Coordinates** — viewport ↔ page-absolute ↔ device pixel conversions, bbox intersection, clamping.
- **Confidence** — `DetectionConfidence` branded type, calibration bands, boost/mean helpers.
- **Evidence** — `VisualEvidence`, `DOMEvidence`, `TemporalEvidence`, `InteractionEvidence`, `RAGEvidence`.
- **Detection** — `DarkPatternDetection`, the central domain object.
- **Scan** — `ScanSession`, `ViewportCapture`, `InteractionCandidate`, reasoning log.
- **Dataset** — `DatasetEntry`, `DatasetTrainingLabel`, `DatasetManifest`, schema version.

## Migration target

Replaces the implicit / duplicated types in:

- `apps/chrome-extension/src/utils/analysisEngine.ts` (`DARK_PATTERN_CATEGORIES`)
- `apps/chrome-extension/src/utils/autoLabeling.ts` (`DARK_PATTERN_TAXONOMY`)
- `apps/chrome-extension/src/utils/datasetDB.ts` (`DatasetEntry`, `AutoLabel`, `VerifiedLabel`)
- `apps/chrome-extension/src/utils/coordinateMapping.ts` / `coordinateUtils.ts` (bbox math)
- `apps/chrome-extension/src/extension/live-guard/scanSession.ts` (`ScanSession`)
- `dataset-collector/config.py` (`TAXONOMY`)
- `dataset-collector/agent/dark_pattern_agent.py` (`Detection` dataclass)

## Usage

```ts
import {
  DARK_PATTERN_TAXONOMY,
  asDarkPatternCategory,
  bboxFromNormalized,
  asDetectionConfidence,
  createScanSession,
} from '@darkpatternhunter/domain';

const category = asDarkPatternCategory('FOMO / Urgency');
const bbox = bboxFromNormalized({ x1: 100, y1: 200, x2: 300, y2: 400 }, 1280, 720);
const confidence = asDetectionConfidence(0.85);
const session = createScanSession(123, 'https://example.com');
```

## License

MIT
