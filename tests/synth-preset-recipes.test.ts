import { describe, it, expect } from 'vitest';
import {
  SYNTH_PRESET_RECIPES,
  type SynthPresetId,
  type SynthParams,
} from '../src/audio/instruments/synth-preset-recipes';

const ALL_PRESET_IDS: SynthPresetId[] = ['bass', 'lead', 'pad', 'keys'];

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
}

function makeParams(v: number): SynthParams {
  return { cutoff: v, attack: v, release: v };
}

describe('SYNTH_PRESET_RECIPES', () => {
  it('has an entry for every SynthPresetId', () => {
    for (const id of ALL_PRESET_IDS) {
      expect(SYNTH_PRESET_RECIPES[id]).toBeDefined();
      expect(typeof SYNTH_PRESET_RECIPES[id].kind).toBe('string');
      expect(typeof SYNTH_PRESET_RECIPES[id].buildOptions).toBe('function');
    }
  });

  it.each(ALL_PRESET_IDS)('%s buildOptions returns finite numbers at 0, 0.5, 1', (id) => {
    for (const v of TEST_PARAM_VALUES) {
      const options = SYNTH_PRESET_RECIPES[id].buildOptions(makeParams(v));
      assertAllNumbersFinite(options);
    }
  });

  it.each(ALL_PRESET_IDS)('%s cutoff mapping is monotonically increasing', (id) => {
    const low = SYNTH_PRESET_RECIPES[id].buildOptions({ cutoff: 0, attack: 0.5, release: 0.5 });
    const mid = SYNTH_PRESET_RECIPES[id].buildOptions({ cutoff: 0.5, attack: 0.5, release: 0.5 });
    const high = SYNTH_PRESET_RECIPES[id].buildOptions({ cutoff: 1, attack: 0.5, release: 0.5 });
    expect(mid.filter.frequency).toBeGreaterThan(low.filter.frequency);
    expect(high.filter.frequency).toBeGreaterThan(mid.filter.frequency);
  });

  it('cutoff 0/1 map to the documented 200-8000 Hz range', () => {
    const low = SYNTH_PRESET_RECIPES.lead.buildOptions({ cutoff: 0, attack: 0.5, release: 0.5 });
    const high = SYNTH_PRESET_RECIPES.lead.buildOptions({ cutoff: 1, attack: 0.5, release: 0.5 });
    expect(low.filter.frequency).toBeCloseTo(200, 5);
    expect(high.filter.frequency).toBeCloseTo(8000, 5);
  });

  it('bass is MonoSynth, lead is Synth, pad/keys are PolySynth', () => {
    expect(SYNTH_PRESET_RECIPES.bass.kind).toBe('MonoSynth');
    expect(SYNTH_PRESET_RECIPES.lead.kind).toBe('Synth');
    expect(SYNTH_PRESET_RECIPES.pad.kind).toBe('PolySynth');
    expect(SYNTH_PRESET_RECIPES.keys.kind).toBe('PolySynth');
  });

  it('pad has a longer attack than lead at the same normalized param', () => {
    const padOpts = SYNTH_PRESET_RECIPES.pad.buildOptions(makeParams(0.5));
    const leadOpts = SYNTH_PRESET_RECIPES.lead.buildOptions(makeParams(0.5));
    expect(padOpts.envelope.attack).toBeGreaterThan(leadOpts.envelope.attack);
  });

  it('keys preset exposes FM-specific params', () => {
    const opts = SYNTH_PRESET_RECIPES.keys.buildOptions(makeParams(0.5));
    expect('harmonicity' in opts).toBe(true);
    expect('modulationIndex' in opts).toBe(true);
  });
});
