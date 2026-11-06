/**
 * @darkpatternhunter/domain — Canonical Dark Pattern Hunter taxonomy.
 *
 * This is the SINGLE source of truth for the 19 dark pattern categories used across
 * the entire Dark Pattern Hunter system (extension, Python collector, fine-tuning pipeline).
 *
 * Version 2.0.0 (Phase 4, research report §taxonomy):
 *   - "Forced Registration" became "Forced Action" (same id 17): registration walls
 *     plus forced app downloads, data disclosure and unrelated required actions.
 *     The old label is still accepted everywhere through ALTERNATE_LABEL_MAP.
 *   - "Preselection" added as id 19 (pre-ticked / pre-selected defaults). Pre-ticked
 *     items go to Preselection, items added without a click to Sneaking, and
 *     Bundling keeps how combined offers are presented.
 *   Ids 1–18 are unchanged, so COCO / YOLO class ids of earlier exports stay valid.
 *
 * Migration target: replaces the 3 duplicated taxonomy definitions in
 *   - apps/chrome-extension/src/utils/analysisEngine.ts (DARK_PATTERN_CATEGORIES)
 *   - apps/chrome-extension/src/utils/autoLabeling.ts (DARK_PATTERN_TAXONOMY)
 *   - dataset-collector/config.py (TAXONOMY)
 */

export const DARK_PATTERN_TAXONOMY = [
  'Nagging',
  'Scarcity & Popularity',
  'FOMO / Urgency',
  'Reference Pricing',
  'Disguised Ads',
  'False Hierarchy',
  'Interface Interference',
  'Misdirection',
  'Hard To Close',
  'Obstruction',
  'Bundling',
  'Sneaking',
  'Hidden Information',
  'Subscription Trap',
  'Roach Motel',
  'Confirmshaming',
  'Forced Action',
  'Gamification Pressure',
  'Preselection',
] as const;

export type DarkPatternCategory = (typeof DARK_PATTERN_TAXONOMY)[number] & {
  readonly __brand: 'DarkPatternCategory';
};

export function asDarkPatternCategory(value: string): DarkPatternCategory {
  if (!isDarkPatternCategory(value)) {
    throw new Error(`Not a valid DarkPatternCategory: ${value}`);
  }
  return value as DarkPatternCategory;
}

export function isDarkPatternCategory(value: string): value is DarkPatternCategory {
  return (DARK_PATTERN_TAXONOMY as readonly string[]).includes(value);
}

export interface TaxonomyEntry {
  readonly id: number;
  readonly label: DarkPatternCategory;
  readonly definition: string;
  readonly counterMeasure: string;
  readonly detectionHints: readonly string[];
}

export const TAXONOMY_ENTRIES: readonly TaxonomyEntry[] = [
  {
    id: 1,
    label: 'Nagging' as DarkPatternCategory,
    definition: 'Repetitive popups, overlays or banners that keep interrupting the user until they comply.',
    counterMeasure: 'Look for a close (X) button, dismiss link, or browser setting to block popups. Report repeated nags to consumer-protection authorities.',
    detectionHints: ['popup that re-appears after dismissal', 'modal that blocks page interaction', 'repeated permission prompts'],
  },
  {
    id: 2,
    label: 'Scarcity & Popularity' as DarkPatternCategory,
    definition: 'Low-stock / high-demand / "X people viewing now" pressure that exaggerates real demand.',
    counterMeasure: 'Cross-check stock claims in an incognito window or after a delay. Ignore urgency timers tied to stock counts.',
    detectionHints: ['"only X left" with low or round number', '"X people viewing now"', '"selling fast" with no verifiable source'],
  },
  {
    id: 3,
    label: 'FOMO / Urgency' as DarkPatternCategory,
    definition: 'Countdowns, "last chance" language, or expiring offers that pressure immediate action.',
    counterMeasure: 'Wait for the timer to expire and observe whether the offer persists. Most urgency timers reset on reload.',
    detectionHints: ['visible countdown timer', '"ends in HH:MM:SS"', '"limited time offer" / "last chance"', 'flashing or pulsing urgency visual'],
  },
  {
    id: 4,
    label: 'Reference Pricing' as DarkPatternCategory,
    definition: '"Was/Now" or crossed-out prices exaggerating the discount, often with a fake original price.',
    counterMeasure: 'Use a price-history tracker (camelcamelcamel, Keepa) to verify the reference price is genuine.',
    detectionHints: ['crossed-out "was" price next to current price', '"X% off" with unverifiable original', 'inflated MSRP for artificial discount'],
  },
  {
    id: 5,
    label: 'Disguised Ads' as DarkPatternCategory,
    definition: 'Ads styled as normal content or buttons, including bait-and-switch where the ad impersonates a UI element.',
    counterMeasure: 'Look for "Sponsored", "Ad", or disclosure labels. Use an ad blocker to suppress disguised ad placements.',
    detectionHints: ['sponsored content styled identically to organic results', 'ad CTA disguised as primary action', 'native ad with tiny or hidden disclosure'],
  },
  {
    id: 6,
    label: 'False Hierarchy' as DarkPatternCategory,
    definition: 'Primary (often paid) option visually overpowering safer/cheaper alternatives, steering the user toward it.',
    counterMeasure: 'Scroll past the highlighted option and compare all alternatives before deciding.',
    detectionHints: ['one CTA visually dominates (size, color, position)', 'alternative options de-emphasized (gray, small, hidden)', '"recommended" badge on most expensive plan'],
  },
  {
    id: 7,
    label: 'Interface Interference' as DarkPatternCategory,
    definition: 'Visual tricks hiding, de-emphasizing or scrambling key actions or information the user needs.',
    counterMeasure: 'Use browser zoom, high-contrast mode, or accessibility tools to surface hidden controls.',
    detectionHints: ['low-contrast text for important info', 'tiny font for legal disclaimers', 'controls hidden behind hover-only reveals'],
  },
  {
    id: 8,
    label: 'Misdirection' as DarkPatternCategory,
    definition: 'Layout or copy drawing attention away from the real consequence of an action.',
    counterMeasure: 'Read the entire flow before clicking. Verify each action\'s outcome in plain language.',
    detectionHints: ['"bait and switch" — promise one thing, deliver another', 'trick questions in opt-out flows', 'visual emphasis steering away from real consequence'],
  },
  {
    id: 9,
    label: 'Hard To Close' as DarkPatternCategory,
    definition: 'Tiny or hidden close buttons, unclear ways to dismiss popups or flows, trapping the user.',
    counterMeasure: 'Try Esc key, clicking outside the modal, or browser back button. File a complaint if escape is impossible.',
    detectionHints: ['close button <20px or low contrast', 'no obvious way to dismiss modal', 'exit requires multiple obscure clicks'],
  },
  {
    id: 10,
    label: 'Obstruction' as DarkPatternCategory,
    definition: 'Extra steps or friction when cancelling, opting out, or leaving — making the unwanted path easier.',
    counterMeasure: 'Persist through the friction. Document the extra steps for a consumer-protection complaint.',
    detectionHints: ['cancel flow requires phone call', 'multi-step cancellation with confirmations', 'exit path buried behind 3+ clicks'],
  },
  {
    id: 11,
    label: 'Bundling' as DarkPatternCategory,
    definition: 'Products or services sold only as a combined package, or presented so the parts cannot be compared or bought separately.',
    counterMeasure: 'Check whether each part is sold on its own and compare the bundle price with the parts.',
    detectionHints: ['add-on only sold together with the product', '"combo" price with no per-item prices', 'warranty / protection plan merged into the product price'],
  },
  {
    id: 12,
    label: 'Sneaking' as DarkPatternCategory,
    definition: 'Hidden fees, taxes, or additions that appear only late in the flow (often at final checkout).',
    counterMeasure: 'Review the final total carefully before paying. Compare to the advertised subtotal.',
    detectionHints: ['total silently increases between steps', 'fees appear only on payment page', 'tax / shipping revealed late'],
  },
  {
    id: 13,
    label: 'Hidden Information' as DarkPatternCategory,
    definition: 'Important terms or fees obscured in fine print or behind clicks, where users won\'t see them.',
    counterMeasure: 'Search the page for "fee", "tax", "auto-renew", and "cancel". Read all linked terms.',
    detectionHints: ['tiny font for legal terms', 'important condition behind "details" link', 'critical info in collapsed section'],
  },
  {
    id: 14,
    label: 'Subscription Trap' as DarkPatternCategory,
    definition: 'Easy sign-up with confusing, buried, or blocked cancellation paths — often auto-renewing.',
    counterMeasure: 'Search "cancel subscription" before signing up. Set a calendar reminder before any trial ends.',
    detectionHints: ['easy subscribe, hard cancel', '"forced continuity" — card charged after trial', 'auto-renewal with no easy opt-out'],
  },
  {
    id: 15,
    label: 'Roach Motel' as DarkPatternCategory,
    definition: 'Easy to enter a state (subscription, trial, newsletter), hard to exit — the asymmetry itself is the pattern.',
    counterMeasure: 'Document the full exit flow before entering. Prefer services with self-serve cancellation.',
    detectionHints: ['one-click subscribe, multi-step cancel', 'no obvious way to delete account', 'exit requires contacting support'],
  },
  {
    id: 16,
    label: 'Confirmshaming' as DarkPatternCategory,
    definition: 'Guilt-tripping or shaming language on "No/Decline" choices, framing the user negatively for opting out.',
    counterMeasure: 'Ignore the emotional framing. Decline based on your actual preference, not the label.',
    detectionHints: ['"No, I prefer to pay full price"', '"No thanks, I don\'t want to save money"', 'decline option framed negatively'],
  },
  {
    id: 17,
    label: 'Forced Action' as DarkPatternCategory,
    definition: 'Requiring an unrelated action to continue: creating an account, installing the app, or giving personal data (email, phone) before browsing, buying or claiming an offer.',
    counterMeasure: 'Try guest checkout, or the website instead of the app. Use a throwaway email. Avoid services that gate browsing behind sign-up.',
    detectionHints: ['"sign in to continue" gating browsing or checkout', 'no guest checkout option', '"enter your phone number to spin"', '"continue in the app" wall'],
  },
  {
    id: 18,
    label: 'Gamification Pressure' as DarkPatternCategory,
    definition: 'Badges, streaks, points, or levels used to push extra spending or engagement beyond the user\'s intent.',
    counterMeasure: 'Disable gamification notifications. Evaluate each purchase independently of streaks or badges.',
    detectionHints: ['"don\'t break your streak!"', 'spinning wheel / scratch card / loot box', 'badge for higher spending tier'],
  },
  {
    id: 19,
    label: 'Preselection' as DarkPatternCategory,
    definition: 'An option chosen for the user in advance (a pre-ticked add-on, insurance, donation, membership, marketing consent or a pricier default) that they must notice and undo.',
    counterMeasure: 'Check every checkbox, switch and default option before paying or signing up, and untick what you did not choose.',
    detectionHints: ['checkbox already ticked for insurance / protection / donation', 'newsletter or partner-sharing consent ticked by default', 'pricier delivery or plan selected by default'],
  },
];

const ALTERNATE_LABEL_MAP_RAW: Record<string, DarkPatternCategory> = {
  scarcity: 'Scarcity & Popularity' as DarkPatternCategory,
  'social proof': 'Scarcity & Popularity' as DarkPatternCategory,
  'social proof pressure': 'Scarcity & Popularity' as DarkPatternCategory,
  'fake scarcity': 'Scarcity & Popularity' as DarkPatternCategory,
  'forced continuity': 'Subscription Trap' as DarkPatternCategory,
  'auto renew': 'Subscription Trap' as DarkPatternCategory,
  'auto-renew': 'Subscription Trap' as DarkPatternCategory,
  'automatic renewal': 'Subscription Trap' as DarkPatternCategory,
  'hidden costs': 'Hidden Information' as DarkPatternCategory,
  'hidden fees': 'Hidden Information' as DarkPatternCategory,
  'hidden terms': 'Hidden Information' as DarkPatternCategory,
  'bait and switch': 'Misdirection' as DarkPatternCategory,
  'bait-and-switch': 'Misdirection' as DarkPatternCategory,
  'trick question': 'Misdirection' as DarkPatternCategory,
  'trick questions': 'Misdirection' as DarkPatternCategory,
  // Taxonomy 1.x label (renamed in 2.0.0).
  'forced registration': 'Forced Action' as DarkPatternCategory,
  'privacy zuckering': 'Forced Action' as DarkPatternCategory,
  'forced login': 'Forced Action' as DarkPatternCategory,
  'forced sign-up': 'Forced Action' as DarkPatternCategory,
  'forced enrollment': 'Forced Action' as DarkPatternCategory,
  'forced enrolment': 'Forced Action' as DarkPatternCategory,
  'forced app download': 'Forced Action' as DarkPatternCategory,
  'forced disclosure': 'Forced Action' as DarkPatternCategory,
  'login wall': 'Forced Action' as DarkPatternCategory,
  'pre-selected': 'Preselection' as DarkPatternCategory,
  'pre-selection': 'Preselection' as DarkPatternCategory,
  'pre-ticked': 'Preselection' as DarkPatternCategory,
  'prechecked': 'Preselection' as DarkPatternCategory,
  'pre-checked': 'Preselection' as DarkPatternCategory,
  'bad defaults': 'Preselection' as DarkPatternCategory,
  'default opt-in': 'Preselection' as DarkPatternCategory,
  'basket sneaking': 'Sneaking' as DarkPatternCategory,
  'drip pricing': 'Hidden Information' as DarkPatternCategory,
  'hard to cancel': 'Roach Motel' as DarkPatternCategory,
  'roach motel': 'Roach Motel' as DarkPatternCategory,
  'easy in hard out': 'Roach Motel' as DarkPatternCategory,
  'visual interference': 'Interface Interference' as DarkPatternCategory,
  'visual hierarchy manipulation': 'Interface Interference' as DarkPatternCategory,
  urgency: 'FOMO / Urgency' as DarkPatternCategory,
  fomo: 'FOMO / Urgency' as DarkPatternCategory,
  'countdown timer': 'FOMO / Urgency' as DarkPatternCategory,
  'fake discount': 'Reference Pricing' as DarkPatternCategory,
  'fake reference price': 'Reference Pricing' as DarkPatternCategory,
  'was now pricing': 'Reference Pricing' as DarkPatternCategory,
  'native ad': 'Disguised Ads' as DarkPatternCategory,
  'disguised advertisement': 'Disguised Ads' as DarkPatternCategory,
  nag: 'Nagging' as DarkPatternCategory,
  'nag screen': 'Nagging' as DarkPatternCategory,
  'repeated prompt': 'Nagging' as DarkPatternCategory,
  friction: 'Obstruction' as DarkPatternCategory,
  'long flow': 'Obstruction' as DarkPatternCategory,
};
export const ALTERNATE_LABEL_MAP: Readonly<Record<string, DarkPatternCategory>> = ALTERNATE_LABEL_MAP_RAW;

export const DETECTION_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type DetectionSeverity = (typeof DETECTION_SEVERITIES)[number];

const CONFIDENCE_BANDS_RAW = {
  UNMISTAKABLE: { min: 0.9, max: 1.0, label: 'Unmistakable manipulation (rare)' },
  STRONG: { min: 0.75, max: 0.89, label: 'Strong evidence + minor ambiguity' },
  PLAUSIBLE: { min: 0.5, max: 0.74, label: 'Plausible but some uncertainty' },
  REJECT: { min: 0.0, max: 0.49, label: 'Do NOT output' },
} as const;
export const CONFIDENCE_BANDS = CONFIDENCE_BANDS_RAW;

export const TAXONOMY_VERSION = '2.0.0';

/**
 * India's Guidelines for Prevention and Regulation of Dark Patterns (CCPA,
 * 2023): the 13 specified dark patterns.
 */
export const CCPA_TYPES = [
  'False Urgency',
  'Basket Sneaking',
  'Confirm Shaming',
  'Forced Action',
  'Subscription Trap',
  'Interface Interference',
  'Bait and Switch',
  'Drip Pricing',
  'Disguised Advertisement',
  'Nagging',
  'Trick Question',
  'SaaS Billing',
  'Rogue Malwares',
] as const;
export type CcpaType = (typeof CCPA_TYPES)[number];

/** Mathur et al. 2019 ("Dark Patterns at Scale") categories. */
export const MATHUR_CATEGORIES = ['Sneaking', 'Urgency', 'Misdirection', 'Social Proof', 'Scarcity', 'Obstruction', 'Forced Action'] as const;
export type MathurCategory = (typeof MATHUR_CATEGORIES)[number];

/**
 * Closest CCPA 2023 type and Mathur 2019 category for each DPH category, for
 * cross-dataset mapping and a regional legal reference. `null` where the
 * source has no counterpart (e.g. Gamification Pressure; Reference Pricing is
 * not one of the 13 CCPA types). The mapping is to the closest type, not an
 * equivalence: see the research report's crosswalk.
 */
export const CATEGORY_CROSSWALK: Readonly<Record<string, { ccpa: CcpaType | null; mathur: MathurCategory | null }>> = {
  Nagging: { ccpa: 'Nagging', mathur: null },
  'Scarcity & Popularity': { ccpa: 'False Urgency', mathur: 'Scarcity' },
  'FOMO / Urgency': { ccpa: 'False Urgency', mathur: 'Urgency' },
  'Reference Pricing': { ccpa: null, mathur: null },
  'Disguised Ads': { ccpa: 'Disguised Advertisement', mathur: null },
  'False Hierarchy': { ccpa: 'Interface Interference', mathur: 'Misdirection' },
  'Interface Interference': { ccpa: 'Interface Interference', mathur: 'Misdirection' },
  Misdirection: { ccpa: 'Trick Question', mathur: 'Misdirection' },
  'Hard To Close': { ccpa: 'Interface Interference', mathur: null },
  Obstruction: { ccpa: null, mathur: 'Obstruction' },
  Bundling: { ccpa: null, mathur: null },
  Sneaking: { ccpa: 'Basket Sneaking', mathur: 'Sneaking' },
  'Hidden Information': { ccpa: 'Drip Pricing', mathur: 'Sneaking' },
  'Subscription Trap': { ccpa: 'Subscription Trap', mathur: 'Sneaking' },
  'Roach Motel': { ccpa: 'Subscription Trap', mathur: 'Obstruction' },
  Confirmshaming: { ccpa: 'Confirm Shaming', mathur: 'Misdirection' },
  'Forced Action': { ccpa: 'Forced Action', mathur: 'Forced Action' },
  'Gamification Pressure': { ccpa: null, mathur: null },
  Preselection: { ccpa: 'Basket Sneaking', mathur: 'Misdirection' },
};

export function getTaxonomyEntry(label: DarkPatternCategory): TaxonomyEntry {
  const entry = TAXONOMY_ENTRIES.find((e) => e.label === label);
  if (!entry) throw new Error(`No taxonomy entry for label: ${label}`);
  return entry;
}

export function getTaxonomyEntryById(id: number): TaxonomyEntry {
  const entry = TAXONOMY_ENTRIES.find((e) => e.id === id);
  if (!entry) throw new Error(`No taxonomy entry for id: ${id}`);
  return entry;
}

export function getCounterMeasure(label: DarkPatternCategory): string {
  return getTaxonomyEntry(label).counterMeasure;
}
