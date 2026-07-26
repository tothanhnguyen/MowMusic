import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MowFileError, packMowFile, unpackMowFile } from '../src/persistence/mow-file-format';

describe('mow-file-format', () => {
  it('roundtrips project + binary payloads byte-identical', () => {
    const project = {
      id: 'proj-1',
      name: 'Test Project',
      bpm: 90,
      tracks: [{ id: 't1', kind: 'audio' }],
    };
    const samples = {
      'sample-a': new Uint8Array([1, 2, 3, 4, 255]),
      'sample-b': new Uint8Array([0, 10, 20]),
    };
    const recordings = {
      'rec-1': new Uint8Array([9, 8, 7, 6, 5]),
    };

    const packed = packMowFile({ project, samples, recordings });
    const result = unpackMowFile(packed);

    expect(result.project).toEqual(project);
    expect(Object.keys(result.samples).sort()).toEqual(Object.keys(samples).sort());
    expect(result.samples['sample-a']).toEqual(samples['sample-a']);
    expect(result.samples['sample-b']).toEqual(samples['sample-b']);
    expect(result.recordings['rec-1']).toEqual(recordings['rec-1']);
  });

  it('roundtrips with no samples/recordings', () => {
    const project = { id: 'empty', name: 'Empty' };
    const packed = packMowFile({ project, samples: {}, recordings: {} });
    const result = unpackMowFile(packed);

    expect(result.project).toEqual(project);
    expect(result.samples).toEqual({});
    expect(result.recordings).toEqual({});
  });

  it('throws MowFileError kind "corrupt" for random non-zip bytes', () => {
    const random = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect(() => unpackMowFile(random)).toThrow(MowFileError);
    try {
      unpackMowFile(random);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MowFileError);
      expect((error as MowFileError).kind).toBe('corrupt');
    }
  });

  it('throws MowFileError kind "corrupt" when manifest.json is missing', () => {
    const zipped = zipSync({
      'project.json': strToU8(JSON.stringify({ id: 'x' })),
    });

    try {
      unpackMowFile(zipped);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MowFileError);
      expect((error as MowFileError).kind).toBe('corrupt');
    }
  });

  it('throws MowFileError kind "unsupported-version" for manifest version 2', () => {
    const zipped = zipSync({
      'manifest.json': strToU8(JSON.stringify({ version: 2 })),
      'project.json': strToU8(JSON.stringify({ id: 'x' })),
    });

    try {
      unpackMowFile(zipped);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MowFileError);
      expect((error as MowFileError).kind).toBe('unsupported-version');
    }
  });

  it('throws MowFileError kind "too-large" when data exceeds 200MB', () => {
    const oversized = new Uint8Array(200 * 1024 * 1024 + 1);

    try {
      unpackMowFile(oversized);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MowFileError);
      expect((error as MowFileError).kind).toBe('too-large');
    }
  });
});
