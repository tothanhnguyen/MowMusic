/**
 * project-storage.ts — IndexedDB persistence for saved projects (store
 * 'projects') and recorded audio blobs (store 'recordings'), both in the
 * shared 'mow-studio' db — see open-mow-database.ts. Used by autosave
 * (spec §5.9) and the project browser for local save/load/list/delete, and
 * by the recording flow (phase 5 task 1) to persist mic takes.
 */

import {
  getMowDatabase,
  PROJECTS_STORE,
  RECORDINGS_STORE,
  type BlobRecord,
  type ProjectRecord,
} from './open-mow-database';
import { toStorageError } from './storage-error';

export { StorageError, type StorageErrorKind } from './storage-error';

/** `listProjects()` result row — metadata only, no full project JSON. */
export interface ProjectListItem {
  id: string;
  name: string;
  updatedAt: number;
}

/** Recorded audio blob + metadata, mirrors `SampleRecord` in sample-blob-storage.ts. */
export type RecordingRecord = BlobRecord;

/** Saves (or replaces) a project's serialized state under `id`. */
export async function saveProject(id: string, name: string, project: unknown): Promise<void> {
  try {
    const db = await getMowDatabase();
    const value: ProjectRecord = { project, name, updatedAt: Date.now() };
    await db.put(PROJECTS_STORE, value, id);
  } catch (error) {
    throw toStorageError(error, `saveProject(${id}) failed`);
  }
}

/** Loads a project by id, or `undefined` if it doesn't exist. */
export async function loadProject(id: string): Promise<ProjectRecord | undefined> {
  try {
    const db = await getMowDatabase();
    return await db.get(PROJECTS_STORE, id);
  } catch (error) {
    throw toStorageError(error, `loadProject(${id}) failed`);
  }
}

/** Deletes a project by id. No-op if it doesn't exist. */
export async function deleteProject(id: string): Promise<void> {
  try {
    const db = await getMowDatabase();
    await db.delete(PROJECTS_STORE, id);
  } catch (error) {
    throw toStorageError(error, `deleteProject(${id}) failed`);
  }
}

/** Lists every saved project's metadata (not the project JSON), most recently updated first. */
export async function listProjects(): Promise<ProjectListItem[]> {
  try {
    const db = await getMowDatabase();
    const [keys, values] = await Promise.all([
      db.getAllKeys(PROJECTS_STORE),
      db.getAll(PROJECTS_STORE),
    ]);
    const items = keys.map((id, i) => ({
      id,
      name: values[i].name,
      updatedAt: values[i].updatedAt,
    }));
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    throw toStorageError(error, 'listProjects failed');
  }
}

/** Stores (or replaces) a recorded audio blob + metadata under `id`. */
export async function putRecording(id: string, value: RecordingRecord): Promise<void> {
  try {
    const db = await getMowDatabase();
    await db.put(RECORDINGS_STORE, value, id);
  } catch (error) {
    throw toStorageError(error, `putRecording(${id}) failed`);
  }
}

/** Fetches a recording by id, or `undefined` if it doesn't exist. */
export async function getRecording(id: string): Promise<RecordingRecord | undefined> {
  try {
    const db = await getMowDatabase();
    return await db.get(RECORDINGS_STORE, id);
  } catch (error) {
    throw toStorageError(error, `getRecording(${id}) failed`);
  }
}

/** Deletes a recording by id. No-op if it doesn't exist. */
export async function deleteRecording(id: string): Promise<void> {
  try {
    const db = await getMowDatabase();
    await db.delete(RECORDINGS_STORE, id);
  } catch (error) {
    throw toStorageError(error, `deleteRecording(${id}) failed`);
  }
}
