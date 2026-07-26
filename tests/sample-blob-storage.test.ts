import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteSample,
  getSample,
  listSamples,
  putSample,
  type SampleRecord,
} from '../src/persistence/sample-blob-storage';

function makeSample(overrides: Partial<SampleRecord> = {}): SampleRecord {
  return {
    blob: new Blob(['fake-audio-bytes'], { type: 'audio/wav' }),
    name: 'kick.wav',
    durationSec: 0.42,
    createdAt: Date.now(),
    ...overrides,
  };
}

// fake-indexeddb persists per-process; reset the underlying store name/db
// between tests by deleting keys we know about rather than deleting the DB
// (deleting mid-suite would race the module-level cached connection).
async function cleanupIds(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => deleteSample(id)));
}

describe('sample-blob-storage', () => {
  it('put/get roundtrip preserves blob + meta', async () => {
    const sample = makeSample({ name: 'roundtrip.wav' });
    try {
      await putSample('roundtrip-id', sample);
      const result = await getSample('roundtrip-id');

      expect(result).toBeDefined();
      expect(result?.name).toBe('roundtrip.wav');
      expect(result?.durationSec).toBe(sample.durationSec);
      expect(result?.createdAt).toBe(sample.createdAt);
      expect(result?.blob).toBeInstanceOf(Blob);
      expect(result?.blob.size).toBe(sample.blob.size);
      expect(result?.blob.type).toBe('audio/wav');
    } finally {
      await cleanupIds(['roundtrip-id']);
    }
  });

  it('delete removes the sample', async () => {
    await putSample('to-delete', makeSample());
    expect(await getSample('to-delete')).toBeDefined();

    await deleteSample('to-delete');

    expect(await getSample('to-delete')).toBeUndefined();
  });

  it('getSample with a missing id resolves to undefined', async () => {
    expect(await getSample('does-not-exist')).toBeUndefined();
  });

  describe('listSamples', () => {
    const ids = ['list-a', 'list-b', 'list-c'];

    beforeEach(async () => {
      await cleanupIds(ids);
    });

    it('returns entries sorted by createdAt descending', async () => {
      const now = Date.now();
      await putSample('list-a', makeSample({ name: 'oldest.wav', createdAt: now - 2000 }));
      await putSample('list-b', makeSample({ name: 'newest.wav', createdAt: now }));
      await putSample('list-c', makeSample({ name: 'middle.wav', createdAt: now - 1000 }));

      const list = await listSamples();
      const relevant = list.filter((item) => ids.includes(item.id));

      expect(relevant.map((item) => item.name)).toEqual(['newest.wav', 'middle.wav', 'oldest.wav']);

      await cleanupIds(ids);
    });
  });
});
