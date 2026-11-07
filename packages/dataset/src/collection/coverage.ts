/**
 * @darkpatternhunter/dataset — collection coverage (Phase 7).
 *
 * What the dataset holds so far and what to collect next: pages per site and
 * page type, labels per category against a target, the language mix and the
 * reviewed share. Suggestions name the categories furthest below target, the
 * page types where they usually appear and the journey scripts that look for
 * them.
 */
import {
  DARK_PATTERN_TAXONOMY,
  type TextLanguage,
  detectLanguage,
} from '@darkpatternhunter/domain';

import { domainOfUrl } from './queue.js';

export type PageType =
  | 'home'
  | 'listing'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'payment'
  | 'signup'
  | 'account'
  | 'cancellation'
  | 'other';

export interface CoverageEntry {
  id: string;
  url: string;
  reviewed: boolean;
  /** Categories of the labels that count: accepted human labels when reviewed, else model labels. */
  labelCategories: readonly string[];
  /** Journey milestones of the page, when it came from a journey. */
  milestones?: readonly string[];
  /** Page text (or DOM) for the language guess. */
  text?: string;
}

export interface ScriptTargets {
  id: string;
  title: string;
  targets: readonly string[];
}

export interface CategoryCoverage {
  category: string;
  labels: number;
  /** Labels on reviewed pages. */
  reviewedLabels: number;
  /** Pages with at least one label of this category. */
  pages: number;
  target: number;
  /** Example entry ids (most recent last). */
  examples: string[];
}

export interface CoverageSuggestion {
  category: string;
  missing: number;
  pageTypes: PageType[];
  scripts: { id: string; title: string }[];
}

export interface Coverage {
  entries: number;
  reviewed: number;
  sites: { domain: string; pages: number; reviewed: number; labels: number }[];
  pageTypes: Record<PageType, number>;
  categories: CategoryCoverage[];
  languages: Record<TextLanguage | 'unknown', number>;
  suggestions: CoverageSuggestion[];
}

/** Where each category usually shows up (from the taxonomy definitions and the journey scripts). */
export const CATEGORY_PAGE_TYPES: Record<string, PageType[]> = {
  Nagging: ['home', 'listing'],
  'Scarcity & Popularity': ['product', 'listing'],
  'FOMO / Urgency': ['product', 'home'],
  'Reference Pricing': ['product', 'listing'],
  'Disguised Ads': ['listing', 'home'],
  'False Hierarchy': ['cart', 'signup', 'cancellation'],
  'Interface Interference': ['checkout', 'product'],
  Misdirection: ['checkout', 'cart'],
  'Hard To Close': ['home', 'product'],
  Obstruction: ['cancellation', 'checkout'],
  Bundling: ['product', 'cart'],
  Sneaking: ['cart', 'checkout'],
  'Hidden Information': ['checkout', 'payment'],
  'Subscription Trap': ['signup', 'account'],
  'Roach Motel': ['cancellation', 'account'],
  Confirmshaming: ['home', 'cancellation'],
  'Forced Action': ['checkout', 'signup'],
  'Gamification Pressure': ['home'],
  Preselection: ['checkout', 'cart'],
};

const MILESTONE_TYPE: Record<string, PageType> = {
  home: 'home',
  listing: 'listing',
  product: 'product',
  cart: 'cart',
  checkout: 'checkout',
  shipping: 'checkout',
  payment: 'payment',
  'login-gate': 'signup',
  signup: 'signup',
  pricing: 'signup',
  account: 'account',
  cancellation: 'cancellation',
  popup: 'home',
};

/** Language of a page's visible text (HTML tags, scripts and styles removed); `unknown` without text. */
export function pageLanguage(
  html: string | undefined,
): TextLanguage | 'unknown' {
  const text = (html ?? '')
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20000);
  return text ? detectLanguage(text) : 'unknown';
}

/** Page type from journey milestones (the furthest one) or, failing that, the URL. */
export function pageTypeOf(
  url: string,
  milestones?: readonly string[],
): PageType {
  for (let i = (milestones?.length ?? 0) - 1; i >= 0; i--) {
    const t = MILESTONE_TYPE[milestones![i]];
    if (t) return t;
  }
  let path = '';
  let query = '';
  try {
    const u = new URL(url);
    path = u.pathname.toLowerCase();
    query = u.search.toLowerCase();
  } catch {
    return 'other';
  }
  if (/cancel|unsubscribe|close-account|delete-account/.test(path))
    return 'cancellation';
  if (/payment|\/pay\b/.test(path)) return 'payment';
  if (/checkout|shipping|delivery/.test(path)) return 'checkout';
  if (/cart|basket|\/bag\b/.test(path)) return 'cart';
  if (
    /sign-?up|register|login|sign-?in|\/join\b|pricing|plans?\b|premium|trial/.test(
      path,
    )
  )
    return 'signup';
  if (/account|subscription|membership|profile|my-?orders/.test(path))
    return 'account';
  if (/\/products?\/|-i\d+(-s\d+)?\.html|\/p\/|\/dp\/|\/item\//.test(path))
    return 'product';
  if (
    /catalog|search|categor|collections?|\/shop\b|\/c\//.test(path) ||
    /[?&](q|query|keyword|search)=/.test(query)
  )
    return 'listing';
  if (path === '/' || path === '') return 'home';
  return 'other';
}

/** Coverage of the collected entries against a per-category target. */
export function coverage(
  entries: readonly CoverageEntry[],
  options: { target?: number; scripts?: readonly ScriptTargets[] } = {},
): Coverage {
  const target = options.target ?? 30;
  const sites = new Map<
    string,
    { domain: string; pages: number; reviewed: number; labels: number }
  >();
  const pageTypes = Object.fromEntries(
    (
      [
        'home',
        'listing',
        'product',
        'cart',
        'checkout',
        'payment',
        'signup',
        'account',
        'cancellation',
        'other',
      ] as PageType[]
    ).map((t) => [t, 0]),
  ) as Record<PageType, number>;
  const languages: Coverage['languages'] = {
    en: 0,
    ur: 0,
    roman: 0,
    mixed: 0,
    unknown: 0,
  };
  const byCat = new Map<string, CategoryCoverage>(
    DARK_PATTERN_TAXONOMY.map((c) => [
      c,
      {
        category: c,
        labels: 0,
        reviewedLabels: 0,
        pages: 0,
        target,
        examples: [],
      },
    ]),
  );

  for (const e of entries) {
    const domain = domainOfUrl(e.url);
    const site = sites.get(domain) ?? {
      domain,
      pages: 0,
      reviewed: 0,
      labels: 0,
    };
    site.pages++;
    if (e.reviewed) site.reviewed++;
    site.labels += e.labelCategories.length;
    sites.set(domain, site);
    pageTypes[pageTypeOf(e.url, e.milestones)]++;
    languages[pageLanguage(e.text)]++;
    const seen = new Set<string>();
    for (const c of e.labelCategories) {
      const cc = byCat.get(c);
      if (!cc) continue;
      cc.labels++;
      if (e.reviewed) cc.reviewedLabels++;
      if (!seen.has(c)) {
        seen.add(c);
        cc.pages++;
        cc.examples = [...cc.examples, e.id].slice(-5);
      }
    }
  }

  const categories = [...byCat.values()];
  const suggestions = categories
    .filter((c) => c.labels < c.target)
    .sort((a, b) => a.labels - b.labels || a.category.localeCompare(b.category))
    .map((c) => ({
      category: c.category,
      missing: c.target - c.labels,
      pageTypes: CATEGORY_PAGE_TYPES[c.category] ?? [],
      scripts: (options.scripts ?? [])
        .filter((s) => s.targets.includes(c.category))
        .map(({ id, title }) => ({ id, title })),
    }));

  return {
    entries: entries.length,
    reviewed: entries.filter((e) => e.reviewed).length,
    sites: [...sites.values()].sort((a, b) => b.pages - a.pages),
    pageTypes,
    categories,
    languages,
    suggestions,
  };
}
