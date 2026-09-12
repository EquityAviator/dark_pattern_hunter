/**
 * @darkpatternhunter/persistence — IndexedDB dataset repository.
 *
 * Migration target: replaces `apps/chrome-extension/src/utils/datasetDB.ts`
 * (the IndexedDB storage layer).
 */

import type { DatasetEntry } from '@darkpatternhunter/domain';
import type { DatasetRepository } from '@darkpatternhunter/dataset';
import { IndexedDBRepository, type IndexedDBRepositoryOptions } from './base-repository.js';

const DATASET_DB_NAME = 'dph_dataset';
const DATASET_DB_VERSION = 1;
const DATASET_STORE_NAME = 'dataset_entries';
const MAX_ENTRIES = 200;

const DB_OPTIONS: IndexedDBRepositoryOptions = {
  dbName: DATASET_DB_NAME,
  version: DATASET_DB_VERSION,
  stores: [
    {
      name: DATASET_STORE_NAME,
      keyPath: 'id',
      indexes: [
        { name: 'url', keyPath: 'url' },
        { name: 'capturedAt', keyPath: 'capturedAt' },
      ],
    },
  ],
  maxItems: MAX_ENTRIES,
};

/**
 * IndexedDB-backed dataset repository.
 *
 * Behaviorally equivalent: legacy `datasetDB.ts` IndexedDB operations.
 */
export class IndexedDBDatasetRepository
  extends IndexedDBRepository<DatasetEntry>
  implements DatasetRepository
{
  constructor() {
    super(DB_OPTIONS, DATASET_STORE_NAME);
  }

  async save(entry: DatasetEntry): Promise<void> {
    await this.put(entry);
  }

  async get(id: string): Promise<DatasetEntry | null> {
    return super.get(id) as Promise<DatasetEntry | null>;
  }

  async getAll(): Promise<DatasetEntry[]> {
    return super.getAll(true) as Promise<DatasetEntry[]>;
  }

  async delete(id: string): Promise<void> {
    return super.delete(id);
  }

  async clear(): Promise<void> {
    return super.clear();
  }

  async count(): Promise<number> {
    return super.count();
  }
}
