import { describe, it, expect } from 'vitest';
import {
  midiToFreq,
  midiToName,
  isBlackKey,
  stepsToSeconds,
} from '../src/audio/note-math';

describe('midiToFreq', () => {
  it('returns exactly 440 for A4 (midi 69)', () => {
    expect(midiToFreq(69)).toBe(440);
  });

  it('returns ~261.63 for middle C (midi 60)', () => {
    expect(midiToFreq(60)).toBeCloseTo(261.63, 2);
  });

  it('is monotonically increasing across an octave', () => {
    expect(midiToFreq(72)).toBeGreaterThan(midiToFreq(60));
  });

  it('doubles frequency exactly one octave up', () => {
    expect(midiToFreq(81)).toBeCloseTo(midiToFreq(69) * 2, 6);
  });

  it('throws on out-of-range midi', () => {
    expect(() => midiToFreq(-1)).toThrow();
    expect(() => midiToFreq(128)).toThrow();
  });
});

describe('midiToName', () => {
  it.each([
    [60, 'C4'],
    [61, 'C#4'],
    [69, 'A4'],
    [0, 'C-1'],
    [127, 'G9'],
  ])('midiToName(%i) === %s', (midi, expected) => {
    expect(midiToName(midi)).toBe(expected);
  });

  it('throws on out-of-range midi', () => {
    expect(() => midiToName(-5)).toThrow();
  });
});

describe('isBlackKey', () => {
  it.each([
    [60, false], // C4
    [61, true], // C#4
    [62, false], // D4
    [63, true], // D#4
    [65, false], // F4
    [66, true], // F#4
    [69, false], // A4
    [70, true], // A#4
  ])('isBlackKey(%i) === %s', (midi, expected) => {
    expect(isBlackKey(midi)).toBe(expected);
  });
});

describe('stepsToSeconds', () => {
  it('stepsToSeconds(4, 120) === 0.5', () => {
    expect(stepsToSeconds(4, 120)).toBe(0.5);
  });

  it('stepsToSeconds(16, 120) equals one bar (2s at 120bpm)', () => {
    expect(stepsToSeconds(16, 120)).toBeCloseTo(2, 6);
  });

  it('stepsToSeconds(0, 120) === 0', () => {
    expect(stepsToSeconds(0, 120)).toBe(0);
  });

  it('throws on non-positive bpm', () => {
    expect(() => stepsToSeconds(4, 0)).toThrow();
    expect(() => stepsToSeconds(4, -10)).toThrow();
  });

  it('throws on negative steps', () => {
    expect(() => stepsToSeconds(-1, 120)).toThrow();
  });
});
