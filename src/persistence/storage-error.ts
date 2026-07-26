/**
 * storage-error.ts — shared typed error wrapper for IndexedDB persistence
 * modules (samples, projects, recordings — see open-mow-database.ts).
 * Distinguishes quota-exceeded failures (spec §7: toast + suggest `.mow`
 * export) from other IDB errors so callers can branch on `.kind`.
 */

export type StorageErrorKind = 'quota' | 'unknown';

/** Typed error thrown by every function in the persistence modules; wraps the original cause. */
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

/** Wraps an unknown error (or passes an existing StorageError through) with a typed `kind`. */
export function toStorageError(error: unknown, message: string): StorageError {
  if (error instanceof StorageError) return error;
  return new StorageError(isQuotaExceeded(error) ? 'quota' : 'unknown', message, error);
}
