import { describe, expect, it } from 'vitest';
import {
  floatSampleToInt16,
  floatToInt16,
  framePcm,
  MP3_FRAME_SIZE,
} from '../src/audio/render/pcm-to-int16';

describe('floatSampleToInt16', () => {
  it('maps 1 to the max positive Int16', () => {
    expect(floatSampleToInt16(1)).toBe(0x7fff);
  });

  it('maps -1 to the min negative Int16', () => {
    expect(floatSampleToInt16(-1)).toBe(-0x8000);
  });

  it('maps 0 to 0', () => {
    expect(floatSampleToInt16(0)).toBe(0);
  });

  it('clamps values above 1', () => {
    expect(floatSampleToInt16(1.5)).toBe(0x7fff);
  });

  it('clamps values below -1', () => {
    expect(floatSampleToInt16(-1.5)).toBe(-0x8000);
  });
});

describe('floatToInt16', () => {
  it('converts every sample and preserves length', () => {
    const input = new Float32Array([0, 1, -1, 0.5, -0.5]);
    const output = floatToInt16(input);

    expect(output.length).toBe(input.length);
    expect(output[0]).toBe(0);
    expect(output[1]).toBe(0x7fff);
    expect(output[2]).toBe(-0x8000);
  });

  it('returns an empty Int16Array for empty input', () => {
    expect(floatToInt16(new Float32Array(0)).length).toBe(0);
  });
});

describe('framePcm', () => {
  it('splits into frames of the default MP3 frame size', () => {
    const pcm = new Int16Array(MP3_FRAME_SIZE * 2 + 100);
    const frames = framePcm(pcm);

    expect(frames.length).toBe(3);
    expect(frames[0].length).toBe(MP3_FRAME_SIZE);
    expect(frames[1].length).toBe(MP3_FRAME_SIZE);
    expect(frames[2].length).toBe(100);
  });

  it('returns exact-multiple input as full-size frames only', () => {
    const pcm = new Int16Array(MP3_FRAME_SIZE * 2);
    const frames = framePcm(pcm);

    expect(frames.length).toBe(2);
    expect(frames.every((f) => f.length === MP3_FRAME_SIZE)).toBe(true);
  });

  it('returns an empty array for empty input', () => {
    expect(framePcm(new Int16Array(0))).toEqual([]);
  });

  it('honors a custom frame size', () => {
    const pcm = new Int16Array(10);
    const frames = framePcm(pcm, 4);

    expect(frames.map((f) => f.length)).toEqual([4, 4, 2]);
  });

  it('throws for a non-positive frame size', () => {
    expect(() => framePcm(new Int16Array(4), 0)).toThrow(RangeError);
  });

  it('preserves sample values across frame boundaries', () => {
    const pcm = new Int16Array([1, 2, 3, 4, 5]);
    const frames = framePcm(pcm, 2);

    expect(Array.from(frames[0])).toEqual([1, 2]);
    expect(Array.from(frames[1])).toEqual([3, 4]);
    expect(Array.from(frames[2])).toEqual([5]);
  });
});
