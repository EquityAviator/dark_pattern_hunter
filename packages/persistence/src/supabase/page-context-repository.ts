/**
 * @darkpatternhunter/persistence — Supabase page-context (RAG) repository.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/ragStore.ts`
 * (Supabase portion).
 */

import { getSupabaseClient } from './supabase-client.js';

/**
 * A stored RAG context entry (Supabase row).
 */
export interface SupabasePageContextEntry {
  readonly sessionId: string;
  readonly url: string;
  readonly domain: string;
  readonly domText: string;
  readonly detectedPatterns: readonly unknown[];
  readonly detectedPrices: readonly string[];
  readonly createdAt: string;
}

/**
 * Supabase-backed page-context (RAG) repository.
 *
 * Behaviorally equivalent: legacy `storePageContext` + `retrievePageContext` in ragStore.ts.
 */
export class SupabasePageContextRepository {
  /**
   * Store a page context entry.
   */
  async store(entry: Omit<SupabasePageContextEntry, 'createdAt'>): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('rag_session_contexts').insert({
      session_id: entry.sessionId,
      url: entry.url,
      domain: entry.domain,
      dom_text: entry.domText,
      detected_patterns: entry.detectedPatterns,
      detected_prices: entry.detectedPrices,
      created_at: new Date().toISOString(),
    });
    if (error) throw error;
  }

  /**
   * Retrieve page context entries by URL + domain match.
   *
   * Behaviorally equivalent: legacy `retrievePageContext` calling the
   * `match_page_contexts_relational` RPC.
   */
  async retrieve(
    sessionId: string,
    url: string,
    matchCount: number = 3,
  ): Promise<SupabasePageContextEntry[]> {
    const supabase = getSupabaseClient();
    let domain = '';
    try {
      domain = new URL(url).hostname;
    } catch {
      domain = '';
    }

    const { data, error } = await supabase.rpc('match_page_contexts_relational', {
      query_url: url,
      query_domain: domain,
      filter_session_id: sessionId,
      match_count: matchCount,
    });

    if (error || !data) return [];

    return (data as Array<Record<string, unknown>>).map((row) => ({
      sessionId: String(row.session_id ?? ''),
      url: String(row.url ?? ''),
      domain: String(row.domain ?? ''),
      domText: String(row.dom_text ?? ''),
      detectedPatterns: (row.detected_patterns as unknown[]) ?? [],
      detectedPrices: (row.detected_prices as string[]) ?? [],
      createdAt: String(row.created_at ?? ''),
    }));
  }
}

/**
 * Regex to extract prices from DOM text (Pakistani e-commerce focused).
 *
 * Behaviorally equivalent: legacy price regex in ragStore.ts.
 */
export const PRICE_REGEX = /(?:Rs\.?|PKR|\$)\s?\d+(?:,\d{3})*(?:\.\d{2})?/gi;

/**
 * Extract prices from DOM text.
 */
export function extractPricesFromDOM(domText: string): string[] {
  return Array.from(domText.matchAll(PRICE_REGEX)).map((m) => m[0]);
}
