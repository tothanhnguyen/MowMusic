/**
 * open-mow-database.ts — single shared IndexedDB connection for the
 * 'mow-studio' database (via `idb`). Every store owner (samples, projects,
 * recordings) reads its shape + version constants from here instead of
 * duplicating openDB()/upgrade() boilerplate — see `sample-blob-storage.ts`
 * and `project-storage.ts`.
 *
 * Schema is versioned via `if (oldVersion < N)` blocks (not a hard
 * switch/case) so a brand-new client jumping straight from 0 to the latest
 * version still creates every store, while an existing client only picks up
 * what's new.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export const DB_NAME = 'mow-studio';
export const DB_VERSION = 2;

export const SAMPLES_STORE = 'samples';
export const PROJECTS_STORE = 'projects';
export const RECORDINGS_STORE = 'recordings';

/** Metadata + blob shape shared by the 'samples' and 'recordings' stores. */
export interface BlobRecord {
  blob: Blob;
  name: string;
  durationSec: number;
  createdAt: number;
}

/** Value shape of the 'projects' store. */
export interface ProjectRecord {
  /** Serialized Project state (spec §4) — never contains blobs directly. */
  project: unknown;
  name: string;
  updatedAt: number;
}

export interface MowStudioDB extends DBSchema {
  [SAMPLES_STORE]: { key: string; value: BlobRecord };
  [PROJECTS_STORE]: { key: string; value: ProjectRecord };
  [RECORDINGS_STORE]: { key: string; value: BlobRecord };
}

function upgrade(db: IDBPDatabase<MowStudioDB>, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore(SAMPLES_STORE);
  }
  if (oldVersion < 2) {
    db.createObjectStore(PROJECTS_STORE);
    db.createObjectStore(RECORDINGS_STORE);
  }
}

let dbPromise: Promise<IDBPDatabase<MowStudioDB>> | null = null;

/** Returns the shared, lazily-opened 'mow-studio' IndexedDB connection. */
export function getMowDatabase(): Promise<IDBPDatabase<MowStudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MowStudioDB>(DB_NAME, DB_VERSION, { upgrade });
  }
  return dbPromise;
}
