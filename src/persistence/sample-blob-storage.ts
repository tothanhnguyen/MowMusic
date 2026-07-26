/**
 * sample-blob-storage.ts — IndexedDB (via `idb`) persistence for uploaded
 * sample audio blobs. Project JSON never embeds blobs directly (spec §3/§9);
 * tracks reference a sample by id and look it up here.
 *
 * Schema is versioned so a future phase can add 'projects'/'recordings'
 * stores without touching or losing existing sample data — see `upgrade()`.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const DB_NAME = 'mow-studio';
const DB_VERSION = 1;
const SAMPLES_STORE = 'samples';

/** Metadata stored alongside every sample blob. */
export interface SampleMeta {
  name: string;
  durationSec: number;
  createdAt: number;
}

/** Full record stored in the 'samples' object store (keyed out-of-line by sample id). */
export interface SampleRecord extends SampleMeta {
  blob: Blob;
}

/** `listSamples()` result row: metadata plus the id it's keyed under. */
export interface SampleListItem extends SampleMeta {
  id: string;
}

interface MowStudioDB extends DBSchema {
  [SAMPLES_STORE]: {
    key: string;
    value: SampleRecord;
  };
}

export type StorageErrorKind = 'quota' | 'unknown';

/** Typed error thrown by every function in this module; wraps the original cause. */
export class StorageError extends Error {
  readonly kind: StorageErrorKind;

  constructor(kind: StorageErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'StorageError';
    this.kind = kind;
  }
}

function isQuotaExceeded(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError';
}

function toStorageError(error: unknown, message: string): StorageError {
  if (error instanceof StorageError) return error;
  return new StorageError(isQuotaExceeded(error) ? 'quota' : 'unknown', message, error);
}

/**
 * Upgrade path, keyed on `oldVersion` (the version the caller's browser had
 * before this open() call). Each future version should add its stores in an
 * `if (oldVersion < N)` block (not a hard switch/case) so a brand-new client
 * jumping straight from 0 to the latest version still creates every store,
 * while an existing client only picks up what's new.
 */
function upgrade(db: IDBPDatabase<MowStudioDB>, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore(SAMPLES_STORE);
  }
  // Phase 5: if (oldVersion < 2) { db.createObjectStore('projects'); db.createObjectStore('recordings'); }
}

let dbPromise: Promise<IDBPDatabase<MowStudioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<MowStudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MowStudioDB>(DB_NAME, DB_VERSION, { upgrade });
  }
  return dbPromise;
}

/** Stores (or replaces) a sample blob + metadata under `id`. */
export async function putSample(id: string, value: SampleRecord): Promise<void> {
  try {
    const db = await getDb();
    await db.put(SAMPLES_STORE, value, id);
  } catch (error) {
    throw toStorageError(error, `putSample(${id}) failed`);
  }
}

/** Fetches a sample record by id, or `undefined` if it doesn't exist. */
export async function getSample(id: string): Promise<SampleRecord | undefined> {
  try {
    const db = await getDb();
    return await db.get(SAMPLES_STORE, id);
  } catch (error) {
    throw toStorageError(error, `getSample(${id}) failed`);
  }
}

/** Deletes a sample by id. No-op if it doesn't exist. */
export async function deleteSample(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(SAMPLES_STORE, id);
  } catch (error) {
    throw toStorageError(error, `deleteSample(${id}) failed`);
  }
}

/** Lists every stored sample's metadata (not the blob itself), newest first. */
export async function listSamples(): Promise<SampleListItem[]> {
  try {
    const db = await getDb();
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
