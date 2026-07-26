/**
 * mow-file-format.ts — pack/unpack the `.mow` project export format
 * (spec §5.9, §7). A `.mow` file is a plain zip (via `fflate`) containing:
 *
 *   manifest.json         — { version: 1 }
 *   project.json          — serialized Project state (spec §4)
 *   samples/{id}.bin       — uploaded sample blobs, keyed by sample id
 *   recordings/{id}.bin    — recorded audio blobs, keyed by recording id
 *
 * Kept separate from `project-storage.ts` (IndexedDB autosave) — this
 * module only deals with the portable export/import archive.
 */

import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

const MANIFEST_VERSION = 1;
const MAX_FILE_SIZE_BYTES = 200 * 1024 * 1024; // 200MB (spec §7 import guard)

const MANIFEST_PATH = 'manifest.json';
const PROJECT_PATH = 'project.json';
const SAMPLES_DIR = 'samples/';
const RECORDINGS_DIR = 'recordings/';

export type MowFileErrorKind = 'corrupt' | 'unsupported-version' | 'too-large';

/** Typed error thrown by `packMowFile`/`unpackMowFile`; wraps the original cause. */
export class MowFileError extends Error {
  readonly kind: MowFileErrorKind;

  constructor(kind: MowFileErrorKind, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'MowFileError';
    this.kind = kind;
  }
}

export interface PackMowFileInput {
  /** Serializable Project state (spec §4). Never contains blobs directly. */
  project: unknown;
  /** Uploaded sample blobs, keyed by sample id. */
  samples: Record<string, Uint8Array>;
  /** Recorded audio blobs, keyed by recording id. */
  recordings: Record<string, Uint8Array>;
}

export interface UnpackMowFileResult {
  project: unknown;
  samples: Record<string, Uint8Array>;
  recordings: Record<string, Uint8Array>;
}

/** Packs a project + its blobs into a `.mow` zip archive. */
export function packMowFile(input: PackMowFileInput): Uint8Array {
  const manifest = { version: MANIFEST_VERSION };
  const entries: Zippable = {
    [MANIFEST_PATH]: strToU8(JSON.stringify(manifest)),
    [PROJECT_PATH]: strToU8(JSON.stringify(input.project)),
  };

  for (const [id, bytes] of Object.entries(input.samples)) {
    entries[`${SAMPLES_DIR}${id}.bin`] = bytes;
  }
  for (const [id, bytes] of Object.entries(input.recordings)) {
    entries[`${RECORDINGS_DIR}${id}.bin`] = bytes;
  }

  return zipSync(entries);
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

/** Extracts the `{id}` from a `samples/{id}.bin` or `recordings/{id}.bin` path. */
function idFromPath(path: string, dir: string): string {
  return path.slice(dir.length, path.length - '.bin'.length);
}

/**
 * Unpacks a `.mow` archive, validating the manifest and project JSON.
 * Throws `MowFileError` with a specific `kind` on any structural problem
 * so the UI can show a targeted message (spec §7: "file hỏng").
 */
export function unpackMowFile(data: Uint8Array): UnpackMowFileResult {
  if (data.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new MowFileError(
      'too-large',
      `.mow file exceeds ${MAX_FILE_SIZE_BYTES} bytes (got ${data.byteLength})`
    );
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(data);
  } catch (error) {
    throw new MowFileError('corrupt', '.mow file is not a valid zip archive', error);
  }

  const manifestBytes = unzipped[MANIFEST_PATH];
  if (!manifestBytes) {
    throw new MowFileError('corrupt', '.mow file is missing manifest.json');
  }

  let manifest: { version?: unknown };
  try {
    manifest = JSON.parse(decodeUtf8(manifestBytes));
  } catch (error) {
    throw new MowFileError('corrupt', 'manifest.json is not valid JSON', error);
  }

  if (manifest.version !== MANIFEST_VERSION) {
    throw new MowFileError(
      'unsupported-version',
      `.mow manifest version ${String(manifest.version)} is not supported (expected ${MANIFEST_VERSION})`
    );
  }

  const projectBytes = unzipped[PROJECT_PATH];
  if (!projectBytes) {
    throw new MowFileError('corrupt', '.mow file is missing project.json');
  }

  let project: unknown;
  try {
    project = JSON.parse(decodeUtf8(projectBytes));
  } catch (error) {
    throw new MowFileError('corrupt', 'project.json is not valid JSON', error);
  }

  const samples: Record<string, Uint8Array> = {};
  const recordings: Record<string, Uint8Array> = {};

  for (const [path, bytes] of Object.entries(unzipped)) {
    if (path.startsWith(SAMPLES_DIR) && path.endsWith('.bin')) {
      samples[idFromPath(path, SAMPLES_DIR)] = bytes;
    } else if (path.startsWith(RECORDINGS_DIR) && path.endsWith('.bin')) {
      recordings[idFromPath(path, RECORDINGS_DIR)] = bytes;
    }
  }

  return { project, samples, recordings };
}
