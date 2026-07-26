import { describe, it, expect } from 'vitest';
import {
  DRUM_RECIPES,
  type DrumType,
  type DrumParams,
} from '../src/audio/instruments/drum-recipes';

const ALL_DRUM_TYPES: DrumType[] = [
  'kick',
  'snare',
  'hihat-closed',
  'hihat-open',
  'clap',
  'tom808',
];

const TEST_PARAM_VALUES = [0, 0.5, 1];

/** Recursively walks a plain object/array and asserts every number it finds is finite. */
function assertAllNumbersFinite(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `${path} should be finite, got ${value}`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertAllNumbersFinite(item, `${path}[${i}]`));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      assertAllNumbersFinite(nested, `${path}.${key}`);
    }
  }
  // strings/undefined/booleans are valid non-numeric fields (e.g. oscillator type) — ignore.
}

function makeParams(v: number): DrumParams {
  return { pitch: v, decay: v, tone: v };
}

describe('DRUM_RECIPES', () => {
  it('has an entry for every DrumType', () => {
    for (const type of ALL_DRUM_TYPES) {
      expect(DRUM_RECIPES[type]).toBeDefined();
      expect(typeof DRUM_RECIPES[type].kind).toBe('string');
      expect(typeof DRUM_RECIPES[type].buildOptions).toBe('function');
    }
  });

  it.each(ALL_DRUM_TYPES)('%s buildOptions returns finite numbers at 0, 0.5, 1', (type) => {
    for (const v of TEST_PARAM_VALUES) {
      const options = DRUM_RECIPES[type].buildOptions(makeParams(v));
      assertAllNumbersFinite(options);
    }
  });

  it('kick and tom808 are MembraneSynth-based', () => {
    expect(DRUM_RECIPES.kick.kind).toBe('MembraneSynth');
    expect(DRUM_RECIPES.tom808.kind).toBe('MembraneSynth');
  });

  it('snare, hihat, and clap are NoiseSynth-based', () => {
    expect(DRUM_RECIPES.snare.kind).toBe('NoiseSynth');
    expect(DRUM_RECIPES['hihat-closed'].kind).toBe('NoiseSynth');
    expect(DRUM_RECIPES['hihat-open'].kind).toBe('NoiseSynth');
    expect(DRUM_RECIPES.clap.kind).toBe('NoiseSynth');
  });

  it('snare includes a body tone component', () => {
    const options = DRUM_RECIPES.snare.buildOptions(makeParams(0.5));
    expect('body' in options && options.body).toBeDefined();
  });

  it('clap schedules exactly 3 micro-bursts', () => {
    const options = DRUM_RECIPES.clap.buildOptions(makeParams(0.5));
    expect('burst' in options && options.burst?.count).toBe(3);
  });

  it('hihat-open has a longer default decay than hihat-closed', () => {
    const closed = DRUM_RECIPES['hihat-closed'].buildOptions(makeParams(0.5));
    const open = DRUM_RECIPES['hihat-open'].buildOptions(makeParams(0.5));
    expect(open.envelope.decay).toBeGreaterThan(closed.envelope.decay);
  });
});
