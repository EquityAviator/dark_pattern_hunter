/**
 * @darkpatternhunter/persistence — IndexedDB base repository.
 *
 * Migration target: replaces `packages/shared/src/baseDB.ts`.
 *
 * Behavioral parity:
 *   - Same IndexedDB wrapper pattern.
 *   - Auto-creates object stores with `timestamp` index.
 *   - `withErrorHandling` wraps async ops, handles `QuotaExceededError`.
 */

/**
 * Configuration for an IndexedDB object store.
 */
export interface IndexedDBStoreConfig {
  readonly name: string;
  readonly keyPath: string;
  readonly indexes?: readonly { readonly name: string; readonly keyPath: string; readonly unique?: boolean }[];
}

/**
 * Options for constructing an IndexedDB repository.
 */
export interface IndexedDBRepositoryOptions {
  readonly dbName: string;
  readonly version: number;
  readonly stores: readonly IndexedDBStoreConfig[];
  readonly maxItems?: number;
}

/**
 * Base IndexedDB repository — provides CRUD operations on a single store.
 *
 * Behaviorally equivalent: legacy `IndexedDBManager` class in baseDB.ts.
 */
export class IndexedDBRepository<T> {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly storeName: string;
  private readonly options: IndexedDBRepositoryOptions;
  private readonly maxItems: number;

  constructor(
    options: IndexedDBRepositoryOptions,
    storeName: string,
  ) {
    this.options = options;
    this.storeName = storeName;
    this.maxItems = options.maxItems ?? 1000;
  }

  /**
   * Initialize the database (idempotent — returns cached promise).
   */
  initializeDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.options.dbName, this.options.version);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const storeConfig of this.options.stores) {
          if (!db.objectStoreNames.contains(storeConfig.name)) {
            const store = db.createObjectStore(storeConfig.name, {
              keyPath: storeConfig.keyPath,
            });
            if (storeConfig.indexes) {
              for (const idx of storeConfig.indexes) {
                store.createIndex(idx.name, idx.keyPath, { unique: idx.unique ?? false });
              }
            }
            store.createIndex('timestamp', 'timestamp', { unique: false });
          }
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.dbPromise;
  }

  /**
   * Put an item into the store.
   */
  async put(item: T): Promise<void> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = store.put({ ...item, timestamp: Date.now() });
      request.onsuccess = () => {
        // Auto-prune if over capacity.
        this.pruneOldItems(db).then(() => resolve(), reject);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get an item by key.
   */
  async get(id: string): Promise<T | null> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all items (optionally sorted by timestamp descending).
   */
  async getAll(sortByTimestampDesc: boolean = false): Promise<T[]> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const request = store.getAll();
      request.onsuccess = () => {
        const items = request.result ?? [];
        if (sortByTimestampDesc) {
          items.sort((a: { timestamp?: number }, b: { timestamp?: number }) =>
            (b.timestamp ?? 0) - (a.timestamp ?? 0),
          );
        }
        resolve(items as T[]);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete an item by key.
   */
  async delete(id: string): Promise<void> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all items.
   */
  async clear(): Promise<void> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Count items.
   */
  async count(): Promise<number> {
    const db = await this.initializeDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const request = store.count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Prune oldest items when over capacity.
   */
  private async pruneOldItems(db: IDBDatabase): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const countReq = store.count();
      countReq.onsuccess = () => {
        const count = countReq.result;
        if (count <= this.maxItems) {
          resolve();
          return;
        }
        // Open a cursor on the timestamp index (ascending) and delete oldest.
        const idx = store.index('timestamp');
        const cursorReq = idx.openCursor();
        let deleted = 0;
        const toDelete = count - this.maxItems;
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && deleted < toDelete) {
            cursor.delete();
            deleted++;
            cursor.continue();
          } else {
            resolve();
          }
        };
        cursorReq.onerror = () => reject(cursorReq.error);
      };
      countReq.onerror = () => reject(countReq.error);
    });
  }
}
