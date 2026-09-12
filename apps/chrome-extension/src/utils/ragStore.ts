import { supabase } from '../lib/supabaseClient';
import { getDebug } from '@darkpatternhunter/configuration';

const debug = getDebug('live-guard:rag');

// ─── Constants ──────────────────────────────────────────────────────────────
const FALLBACK_DB_NAME = 'dph-rag-fallback';
const FALLBACK_DB_VERSION = 1;
const FALLBACK_STORE_NAME = 'rag-contexts';

// ─── Interfaces ──────────────────────────────────────────────────────────────
export interface RAGContextEntry {
  id?: string;
  user_id?: string | null;
  session_id: string;
  url: string;
  dom_text: string;
  detected_patterns: any[];
  is_public: boolean;
  created_at?: string;
}

// ─── IndexedDB Fallback Setup ───────────────────────────────────────────────
function initFallbackDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(FALLBACK_DB_NAME, FALLBACK_DB_VERSION);

    request.onerror = () => {
      debug('Failed to open local RAG database');
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FALLBACK_STORE_NAME)) {
        const store = db.createObjectStore(FALLBACK_STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('session_id', 'session_id', { unique: false });
        store.createIndex('url', 'url', { unique: false });
      }
    };
  });
}

async function storeLocalFallback(entry: RAGContextEntry): Promise<void> {
  try {
    const db = await initFallbackDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([FALLBACK_STORE_NAME], 'readwrite');
      const store = transaction.objectStore(FALLBACK_STORE_NAME);
      const request = store.add(entry);

      request.onsuccess = () => {
        debug('Stored RAG context locally in fallback DB');
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (err) {
    debug('IndexedDB fallback storage failed:', err);
  }
}

async function retrieveLocalFallback(
  sessionId: string,
  limit: number,
): Promise<RAGContextEntry[]> {
  try {
    const db = await initFallbackDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([FALLBACK_STORE_NAME], 'readonly');
      const store = transaction.objectStore(FALLBACK_STORE_NAME);
      const index = store.index('session_id');
      const request = index.openCursor(IDBKeyRange.only(sessionId), 'prev');

      const results: RAGContextEntry[] = [];
      request.onsuccess = (event: any) => {
        const cursor = event.target.result;
        if (cursor && results.length < limit) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (err) {
    debug('IndexedDB fallback retrieval failed, returning empty context:', err);
    return [];
  }
}

// ─── Main Interface Methods ──────────────────────────────────────────────────

/**
 * Save current page context to Supabase and cache it locally.
 */
export async function storePageContext(
  sessionId: string,
  url: string,
  domText: string,
  detectedPatterns: any[],
): Promise<void> {
  // 1. Fetch authenticated Supabase user if logged in
  let userId: string | null = null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id || null;
  } catch {
    // Ignore and proceed anonymously
  }

  // Extract likely prices to help AI detect 'Sneaking' across steps
  const prices = domText.match(/(?:Rs\.?|PKR|\$)\s?\d+(?:,\d{3})*(?:\.\d{2})?/gi) || [];
  const uniquePrices = [...new Set(prices)];
  const enrichedDomText = uniquePrices.length > 0 
    ? `[DETECTED PRICES ON PAGE: ${uniquePrices.join(', ')}]\n` + domText 
    : domText;

  const entry: RAGContextEntry = {
    session_id: sessionId,
    user_id: userId,
    url,
    dom_text: enrichedDomText,
    detected_patterns: detectedPatterns || [],
    is_public: detectedPatterns && detectedPatterns.length > 0, // share verified patterns publicly
  };

  // 2. Try to save to Supabase
  try {
    const { error } = await supabase.from('rag_session_contexts').insert([entry]);
    if (error) {
      throw error;
    }
    debug('Stored RAG context successfully in Supabase');
  } catch (err) {
    debug('Supabase RAG storage failed, defaulting to local cache:', err);
  }

  // 3. Always store locally in IndexDB for hybrid offline resilience
  await storeLocalFallback(entry);
}

/**
 * Retrieve similar historical pages from Supabase or IndexedDB fallback.
 */
export async function retrievePageContext(
  sessionId: string,
  url: string,
  limit = 3,
): Promise<RAGContextEntry[]> {
  // 1. Extract hostname for domain-level relational matching
  let domain = '';
  try {
    domain = new URL(url).hostname;
  } catch {
    domain = url;
  }

  // 2. Try Supabase relational matching (pgvector-free, safe for all regions)
  try {
    const { data, error } = await supabase.rpc('match_page_contexts_relational', {
      query_url: url,
      query_domain: domain,
      filter_session_id: sessionId,
      match_count: limit,
    });

    if (error) {
      throw error;
    }

    if (Array.isArray(data) && data.length > 0) {
      debug(`Retrieved ${data.length} contexts from Supabase using relational URL/domain matching`);
      return data as RAGContextEntry[];
    }
  } catch (err) {
    debug('Supabase relational matching failed, executing IndexedDB fallback:', err);
  }

  // 3. Offline Fallback to IndexedDB (ordered by recent interactions)
  debug('Using local IndexedDB for RAG context matching');
  return await retrieveLocalFallback(sessionId, limit);
}
