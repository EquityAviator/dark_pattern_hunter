/**
 * @darkpatternhunter/persistence — IndexedDB RAG fallback repository.
 *
 * Migration target: replaces the IndexedDB fallback in
 * `apps/chrome-extension/src/utils/ragStore.ts`.
 */

import { IndexedDBRepository, type IndexedDBRepositoryOptions } from './base-repository.js';

/**
 * A stored RAG context entry.
 */
export interface RAGContextEntry {
  readonly id: string; // `${sessionId}::${url}`
  readonly sessionId: string;
  readonly url: string;
  readonly domain: string;
  readonly domText: string;
  readonly detectedPatterns: readonly unknown[];
  readonly detectedPrices: readonly string[];
  readonly timestamp?: number;
}

const RAG_DB_NAME = 'dph-rag-fallback';
const RAG_DB_VERSION = 1;
const RAG_STORE_NAME = 'rag-contexts';
const MAX_RAG_ENTRIES = 200;

const RAG_DB_OPTIONS: IndexedDBRepositoryOptions = {
  dbName: RAG_DB_NAME,
  version: RAG_DB_VERSION,
  stores: [
    {
      name: RAG_STORE_NAME,
      keyPath: 'id',
      indexes: [
        { name: 'session_id', keyPath: 'sessionId' },
        { name: 'url', keyPath: 'url' },
        { name: 'domain', keyPath: 'domain' },
      ],
    },
  ],
  maxItems: MAX_RAG_ENTRIES,
};

/**
 * IndexedDB-backed RAG context repository (fallback for when Supabase is unavailable).
 */
export class IndexedDBRAGRepository extends IndexedDBRepository<RAGContextEntry> {
  constructor() {
    super(RAG_DB_OPTIONS, RAG_STORE_NAME);
  }

  /**
   * Retrieve RAG contexts by session ID (most recent first).
   */
  async getBySessionId(sessionId: string, limit: number = 3): Promise<RAGContextEntry[]> {
    const all = await this.getAll(true);
    return all.filter((e) => e.sessionId === sessionId).slice(0, limit);
  }

  /**
   * Retrieve RAG contexts by URL or domain.
   */
  async getByUrl(url: string, limit: number = 3): Promise<RAGContextEntry[]> {
    const all = await this.getAll(true);
    const domain = new URL(url).hostname;
    const matching = all.filter(
      (e) => e.url === url || e.domain === domain,
    );
    return matching.slice(0, limit);
  }
}
