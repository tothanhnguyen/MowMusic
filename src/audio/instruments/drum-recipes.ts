/**
 * drum-recipes.ts — pure synthesis data for the 6 built-in drum sounds.
 *
 * No 'tone' import: only maps normalized 0–1 knob values (pitch/decay/
 * tone) to plain option objects. A later phase's `drum-synth-factory.ts`
 * reads `DRUM_RECIPES[type].kind` to pick the Tone.js constructor(s) and
 * passes `buildOptions(params)` straight into them. Staying pure keeps
 * this trivially unit testable without an AudioContext.
 */

export type DrumType =
  | 'kick'
  | 'snare'
  | 'hihat-closed'
  | 'hihat-open'
  | 'clap'
  | 'tom808';

/** Each param is normalized 0–1; 0.5 is the recipe's "default" sound. */
export interface DrumParams {
  pitch: number;
  decay: number;
  tone: number;
}

/** Primary Tone.js synth class each recipe is built around. */
export type DrumSynthKind = 'MembraneSynth' | 'NoiseSynth';

interface Envelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

/** Options for kick/tom808 — both pitch-drop MembraneSynth voices. */
export interface MembraneSynthOptions {
  /** Base note frequency in Hz, before Tone.js's own pitch envelope. */
  baseFrequency: number;
  /** Depth (in octaves) of the pitch-drop envelope — the "thump" character. */
  octaves: number;
  /** How fast the pitch envelope decays, in seconds. */
  pitchDecay: number;
  oscillator: { type: 'sine' };
  envelope: Envelope;
}

/** Short tonal component layered under noise (snare's "body"). */
export interface NoiseBodyOptions {
  frequency: number;
  envelope: Envelope;
}

/** Micro-burst repeat (clap's characteristic triple-hit). */
export interface NoiseBurstOptions {
  count: number;
  spacingSeconds: number;
}

/** Options for snare/hihat/clap — all built on filtered NoiseSynth. */
export interface NoiseSynthOptions {
  noiseType: 'white' | 'pink';
  envelope: Envelope;
  filter: { type: 'highpass' | 'bandpass' | 'lowpass'; frequency: number; Q: number };
  body?: NoiseBodyOptions;
  burst?: NoiseBurstOptions;
}

export type DrumSynthOptions = MembraneSynthOptions | NoiseSynthOptions;

export interface DrumRecipe {
  kind: DrumSynthKind;
  /** Maps normalized 0–1 params to concrete Tone.js constructor options. */
  buildOptions: (params: DrumParams) => DrumSynthOptions;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lerp(min: number, max: number, t: number): number {
  return min + (max - min) * clamp01(t);
}

/** Shifts a base frequency by up to ±1 octave as pitch sweeps 0→1 (0.5 = unshifted). */
function pitchShift(baseFreqHz: number, pitch: number): number {
  return baseFreqHz * Math.pow(2, 2 * (clamp01(pitch) - 0.5));
}

/** Shorthand for a percussive envelope: fast attack, no sustain, short release. */
function percEnvelope(decaySec: number, releaseSec = 0.05): Envelope {
  return { attack: 0.001, decay: decaySec, sustain: 0, release: releaseSec };
}

const C1_HZ = 32.7; // kick base note
const A0_HZ = 27.5; // 808 tom default root note

export const DRUM_RECIPES: Record<DrumType, DrumRecipe> = {
  // Kick: MembraneSynth, pitch-drop around C1, decay ~0.4s at default params.
  kick: {
    kind: 'MembraneSynth',
    buildOptions: ({ pitch, decay, tone }) => ({
      baseFrequency: pitchShift(C1_HZ, pitch),
      octaves: lerp(2, 6, tone),
      pitchDecay: lerp(0.02, 0.1, tone),
      oscillator: { type: 'sine' },
      envelope: percEnvelope(lerp(0.1, 0.7, decay), 0.1), // 0.5 -> 0.4s
    }),
  },

  // Snare: NoiseSynth (white noise, decay 0.2s default) + 180Hz body tone.
  snare: {
    kind: 'NoiseSynth',
    buildOptions: ({ pitch, decay, tone }) => ({
      noiseType: 'white',
      envelope: percEnvelope(lerp(0.05, 0.35, decay)), // 0.5 -> 0.2s
      filter: { type: 'highpass', frequency: lerp(500, 4000, tone), Q: 1 },
      body: { frequency: pitchShift(180, pitch), envelope: percEnvelope(0.1) },
    }),
  },

  // Hihat closed: highpass noise centered ~8kHz, short decay (0.05s default).
  'hihat-closed': {
    kind: 'NoiseSynth',
    buildOptions: ({ decay, tone }) => ({
      noiseType: 'white',
      envelope: percEnvelope(lerp(0.01, 0.09, decay), 0.01), // 0.5 -> 0.05s
      filter: { type: 'highpass', frequency: lerp(4000, 12000, tone), Q: 0.7 }, // 0.5 -> 8kHz
    }),
  },

  // Hihat open: same filtering as closed, longer decay (0.3s default).
  'hihat-open': {
    kind: 'NoiseSynth',
    buildOptions: ({ decay, tone }) => ({
      noiseType: 'white',
      envelope: percEnvelope(lerp(0.05, 0.55, decay)), // 0.5 -> 0.3s
      filter: { type: 'highpass', frequency: lerp(4000, 12000, tone), Q: 0.7 }, // 0.5 -> 8kHz
    }),
  },

  // Clap: bandpass noise ~1.5kHz with 3 micro-bursts 10ms apart.
  clap: {
    kind: 'NoiseSynth',
    buildOptions: ({ decay, tone }) => ({
      noiseType: 'white',
      envelope: percEnvelope(lerp(0.05, 0.4, decay)),
      filter: { type: 'bandpass', frequency: lerp(500, 2500, tone), Q: 2 }, // 0.5 -> 1.5kHz
      burst: { count: 3, spacingSeconds: 0.01 },
    }),
  },

  // 808 tom: MembraneSynth, long sustain, default root note A0.
  tom808: {
    kind: 'MembraneSynth',
    buildOptions: ({ pitch, decay, tone }) => ({
      baseFrequency: pitchShift(A0_HZ, pitch),
      octaves: lerp(0.5, 3, tone),
      pitchDecay: lerp(0.01, 0.05, tone),
      oscillator: { type: 'sine' },
      envelope: percEnvelope(lerp(0.3, 3.0, decay), 0.2), // long sustain by design
    }),
  },
};
