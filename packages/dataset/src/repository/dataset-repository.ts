/**
 * @darkpatternhunter/dataset — Dataset repository interface.
 *
 * The actual IndexedDB / Supabase implementations live in
 * `@darkpatternhunter/persistence`.
 */

import type { DatasetEntry } from '@darkpatternhunter/domain';

/**
 * A repository for persisting dataset entries.
 *
 * Implementations:
 *   - `IndexedDBDatasetRepository` (in @darkpatternhunter/persistence)
 *   - `SupabaseDatasetRepository` (in @darkpatternhunter/persistence)
 */
export interface DatasetRepository {
  save(entry: DatasetEntry): Promise<void>;
  get(id: string): Promise<DatasetEntry | null>;
  getAll(): Promise<DatasetEntry[]>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
  count(): Promise<number>;
}
