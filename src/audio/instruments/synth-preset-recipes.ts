/**
 * synth-preset-recipes.ts — pure synthesis data for the 4 built-in
 * piano-roll synth presets (bass/lead/pad/keys).
 *
 * No 'tone' import: only maps normalized 0–1 knob values (cutoff/attack/
 * release) to plain option objects. A later phase's
 * `synth-preset-factory.ts` reads `kind` to pick the Tone.js
 * constructor and passes `buildOptions(params)` straight into it.
 */

export type SynthPresetId = 'bass' | 'lead' | 'pad' | 'keys';

/** Each param is normalized 0–1; 0.5 is the recipe's "default" sound. */
export interface SynthParams {
  cutoff: number;
  attack: number;
  release: number;
}

/** Tone.js voice class each preset is built around. */
export type SynthKind = 'MonoSynth' | 'Synth' | 'PolySynth';

interface Envelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

interface FilterOptions {
  type: 'lowpass';
  frequency: number;
  Q: number;
}

export interface MonoSynthOptions {
  oscillator: { type: 'sawtooth' | 'square' | 'sine' | 'triangle' };
  envelope: Envelope;
  filter: FilterOptions;
}

export interface BasicSynthOptions {
  oscillator: { type: 'sawtooth' | 'sine' | 'triangle' };
  envelope: Envelope;
  filter: FilterOptions;
}

/** PolySynth(FMSynth) needs FM-specific ratio/depth params in addition. */
export interface FMSynthOptions extends BasicSynthOptions {
  harmonicity: number;
  modulationIndex: number;
}

export type SynthOptions = MonoSynthOptions | BasicSynthOptions | FMSynthOptions;

export interface SynthRecipe {
  kind: SynthKind;
  /** PolySynth presets cap polyphony to bound CPU (see phase-03 risk notes). */
  maxPolyphony?: number;
  /** Maps normalized 0–1 params to concrete Tone.js constructor options. */
  buildOptions: (params: SynthParams) => SynthOptions;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lerp(min: number, max: number, t: number): number {
  return min + (max - min) * clamp01(t);
}

/** cutoff 0–1 → 200–8000 Hz, logarithmic (matches how ears perceive pitch/brightness). */
function cutoffToHz(cutoff: number): number {
  const t = clamp01(cutoff);
  return 200 * Math.pow(8000 / 200, t);
}

/** attack 0–1 → 0.005–1s, linear. */
function attackToSeconds(attack: number): number {
  return lerp(0.005, 1, attack);
}

/** release 0–1 → 0.05–2s, linear. */
function releaseToSeconds(release: number): number {
  return lerp(0.05, 2, release);
}

export const SYNTH_PRESET_RECIPES: Record<SynthPresetId, SynthRecipe> = {
  // Bass: MonoSynth, sawtooth through a lowpass filter driven by cutoff.
  bass: {
    kind: 'MonoSynth',
    buildOptions: ({ cutoff, attack, release }) => ({
      oscillator: { type: 'sawtooth' },
      envelope: {
        attack: attackToSeconds(attack),
        decay: 0.1,
        sustain: 0.6,
        release: releaseToSeconds(release),
      },
      filter: { type: 'lowpass', frequency: cutoffToHz(cutoff), Q: 1 },
    }),
  },

  // Lead: plain Synth, bright sawtooth, snappier default envelope than bass.
  lead: {
    kind: 'Synth',
    buildOptions: ({ cutoff, attack, release }) => ({
      oscillator: { type: 'sawtooth' },
      envelope: {
        attack: attackToSeconds(attack),
        decay: 0.05,
        sustain: 0.8,
        release: releaseToSeconds(release),
      },
      filter: { type: 'lowpass', frequency: cutoffToHz(cutoff), Q: 2 },
    }),
  },

  // Pad: PolySynth(Synth), sine/triangle blend, deliberately long attack for swells.
  pad: {
    kind: 'PolySynth',
    maxPolyphony: 8,
    buildOptions: ({ cutoff, attack, release }) => ({
      oscillator: { type: 'triangle' },
      envelope: {
        // Pads bias toward slow swells: floor raised vs. the shared default range.
        attack: lerp(0.2, 3, attack),
        decay: 0.3,
        sustain: 0.9,
        release: releaseToSeconds(release),
      },
      filter: { type: 'lowpass', frequency: cutoffToHz(cutoff), Q: 0.7 },
    }),
  },

  // Keys: PolySynth(FMSynth). Cutoff does double duty — filter brightness and
  // FM modulation depth — so a single knob still shapes overall brightness.
  keys: {
    kind: 'PolySynth',
    maxPolyphony: 8,
    buildOptions: ({ cutoff, attack, release }) => ({
      oscillator: { type: 'sine' },
      envelope: {
        attack: attackToSeconds(attack),
        decay: 0.2,
        sustain: 0.5,
        release: releaseToSeconds(release),
      },
      filter: { type: 'lowpass', frequency: cutoffToHz(cutoff), Q: 1 },
      harmonicity: 3,
      modulationIndex: lerp(2, 20, cutoff),
    }),
  },
};
