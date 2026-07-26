/**
 * project-types.ts — canonical project data model (spec §4).
 *
 * Project state is plain, serializable JSON: no class instances, no
 * functions, no Tone.js references. Audio blobs (recordings, samples)
 * live in IndexedDB and are referenced here by id only.
 */

export type DrumType = 'kick' | 'snare' | 'hihat-closed' | 'hihat-open' | 'clap' | 'tom808';

export type SynthPresetId = 'bass' | 'lead' | 'pad' | 'keys';

/** One step in a sequencer row. velocity is normalized 0–1. */
export interface StepData {
  active: boolean;
  velocity: number;
}

/** One piano-roll note. pitch is a MIDI note number (0–127). */
export interface Note {
  id: string;
  pitch: number;
  startStep: number;
  duration: number;
  velocity: number;
}

export type SamplerMode = 'pitched' | 'one-shot';

export type EffectType = 'reverb' | 'delay' | 'eq3' | 'compressor';

export interface EffectSettings {
  type: EffectType;
  params: Record<string, number>;
  enabled: boolean;
}

/** Fields shared by every track kind. */
export interface TrackBase {
  id: string;
  name: string;
  color: string;
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  effects: EffectSettings[];
}

export interface DrumTrack extends TrackBase {
  kind: 'drum';
  drumType: DrumType;
  synthParams: Record<string, number>;
}

export interface SynthTrack extends TrackBase {
  kind: 'synth';
  preset: SynthPresetId;
  synthParams: Record<string, number>;
}

export interface SamplerTrack extends TrackBase {
  kind: 'sampler';
  sampleId: string | null;
  /** 'pitched' plays back on the piano roll (re-pitched from rootNote); 'one-shot' triggers on the step grid like a drum. */
  mode: SamplerMode;
  rootNote: number;
  playbackParams: Record<string, number>;
}

export interface AudioTrack extends TrackBase {
  kind: 'audio';
}

export type Track = DrumTrack | SynthTrack | SamplerTrack | AudioTrack;

export interface Pattern {
  id: string;
  name: string;
  length: 16 | 32;
  /** Keyed by track id. */
  steps: Record<string, StepData[]>;
  /** Keyed by track id. */
  notes: Record<string, Note[]>;
}

export interface PatternClip {
  kind: 'pattern';
  patternId: string;
  startBar: number;
  lengthBars: number;
}

export interface AudioClip {
  kind: 'audio';
  blobId: string;
  startBar: number;
  offsetSec: number;
  durationSec: number;
  gainDb: number;
}

export type Clip = PatternClip | AudioClip;

export interface Project {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  tracks: Track[];
  patterns: Pattern[];
  arrangement: Clip[];
  masterEffects: EffectSettings[];
}
