/**
 * sample-blob-storage.ts — IndexedDB persistence for uploaded sample audio
 * blobs (store 'samples' in the shared 'mow-studio' db — see
 * open-mow-database.ts). Project JSON never embeds blobs directly (spec
 * §3/§9); tracks reference a sample by id and look it up here.
 */

import { getMowDatabase, SAMPLES_STORE, type BlobRecord } from './open-mow-database';
import { toStorageError } from './storage-error';

export { StorageError, type StorageErrorKind } from './storage-error';

/** Metadata stored alongside every sample blob. */
export type SampleMeta = Omit<BlobRecord, 'blob'>;

/** Full record stored in the 'samples' object store (keyed out-of-line by sample id). */
export type SampleRecord = BlobRecord;

/** `listSamples()` result row: metadata plus the id it's keyed under. */
export interface SampleListItem extends SampleMeta {
  id: string;
}

/** Stores (or replaces) a sample blob + metadata under `id`. */
export async function putSample(id: string, value: SampleRecord): Promise<void> {
  try {
    const db = await getMowDatabase();
    await db.put(SAMPLES_STORE, value, id);
  } catch (error) {
    throw toStorageError(error, `putSample(${id}) failed`);
  }
}

/** Fetches a sample record by id, or `undefined` if it doesn't exist. */
export async function getSample(id: string): Promise<SampleRecord | undefined> {
  try {
    const db = await getMowDatabase();
    return await db.get(SAMPLES_STORE, id);
  } catch (error) {
    throw toStorageError(error, `getSample(${id}) failed`);
  }
}

/** Deletes a sample by id. No-op if it doesn't exist. */
export async function deleteSample(id: string): Promise<void> {
  try {
    const db = await getMowDatabase();
    await db.delete(SAMPLES_STORE, id);
  } catch (error) {
    throw toStorageError(error, `deleteSample(${id}) failed`);
  }
}

/** Lists every stored sample's metadata (not the blob itself), newest first. */
export async function listSamples(): Promise<SampleListItem[]> {
  try {
    const db = await getMowDatabase();
    const [keys, values] = await Promise.all([
      db.getAllKeys(SAMPLES_STORE),
      db.getAll(SAMPLES_STORE),
    ]);
    const items = keys.map((id, i) => ({ id, ...values[i] }));
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    throw toStorageError(error, 'listSamples failed');
  }
}
