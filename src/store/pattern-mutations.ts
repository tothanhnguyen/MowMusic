/**
 * pattern-mutations.ts — pure, dependency-free helpers used by
 * `project-store.ts`'s pattern/track actions. Kept separate so the
 * store file itself stays thin (action wiring only) and these small
 * pieces of logic stay trivially unit-testable in isolation.
 */

import type { DrumTrack, DrumType, Note, Pattern, StepData, Track } from './project-types';

export const MAX_DRUM_TRACKS = 8;
export const PATTERN_NAME_MAX_LEN = 40;
const DEFAULT_STEP_VELOCITY = 0.8;

const TRACK_COLOR_TOKENS = [
  'var(--track-1)',
  'var(--track-2)',
  'var(--track-3)',
  'var(--track-4)',
  'var(--track-5)',
];

const DRUM_TRACK_LABELS: Record<DrumType, string> = {
  kick: 'Kick',
  snare: 'Snare',
  'hihat-closed': 'Hi-Hat',
  'hihat-open': 'Open Hat',
  clap: 'Clap',
  tom808: '808',
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Prefixed random id — readable in devtools, unique enough for a local-only project. */
export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function emptySteps(length: number): StepData[] {
  return Array.from({ length }, () => ({ active: false, velocity: DEFAULT_STEP_VELOCITY }));
}

export function truncateName(name: string): string {
  return name.slice(0, PATTERN_NAME_MAX_LEN);
}

export function drumTrackLabel(drumType: DrumType): string {
  return DRUM_TRACK_LABELS[drumType];
}

export function nextTrackColor(existingTrackCount: number): string {
  return TRACK_COLOR_TOKENS[existingTrackCount % TRACK_COLOR_TOKENS.length];
}

/** Returns a shallow copy of `record` with `key` removed (avoids unused-binding lint noise). */
export function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

/** Deep-ish clone of a pattern's steps/notes for `duplicatePattern` (new arrays, same leaf shape). */
export function clonePatternBody(pattern: Pattern): Pick<Pattern, 'steps' | 'notes'> {
  const steps: Record<string, StepData[]> = {};
  for (const [trackId, arr] of Object.entries(pattern.steps)) {
    steps[trackId] = arr.map((step) => ({ ...step }));
  }
  const notes: Record<string, Note[]> = {};
  for (const [trackId, arr] of Object.entries(pattern.notes)) {
    notes[trackId] = arr.map((note) => ({ ...note }));
  }
  return { steps, notes };
}

/**
 * Resizes every track's step array to `length`: growing keeps existing
 * steps and appends empty ones; shrinking truncates. Notes starting at
 * or past the new length are dropped. Sibling step object references
 * are preserved (only the resized boundary changes) so unaffected
 * `step-pad` selectors don't re-render.
 */
export function resizePatternSteps(pattern: Pattern, length: 16 | 32): Pick<Pattern, 'steps' | 'notes'> {
  const steps: Record<string, StepData[]> = {};
  for (const [trackId, arr] of Object.entries(pattern.steps)) {
    steps[trackId] = length > arr.length ? [...arr, ...emptySteps(length - arr.length)] : arr.slice(0, length);
  }
  const notes: Record<string, Note[]> = {};
  for (const [trackId, arr] of Object.entries(pattern.notes)) {
    notes[trackId] = arr.filter((note) => note.startStep < length);
  }
  return { steps, notes };
}

export function createEmptyPattern(id: string, name: string, tracks: Track[], length: 16 | 32 = 16): Pattern {
  const steps: Record<string, StepData[]> = {};
  const notes: Record<string, Note[]> = {};
  for (const track of tracks) {
    steps[track.id] = emptySteps(length);
    notes[track.id] = [];
  }
  return { id, name, length, steps, notes };
}

export function createDrumTrack(id: string, drumType: DrumType, color: string): DrumTrack {
  return {
    id,
    name: drumTrackLabel(drumType),
    color,
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    effects: [],
    kind: 'drum',
    drumType,
    synthParams: {},
  };
}

/**
 * Mute/solo resolution shared by the UI and the audio engine's scheduler:
 * when any track is soloed, only soloed tracks are audible — everything
 * else (including a soloed track's own siblings) is treated as muted
 * regardless of its individual `mute` flag.
 */
export function getAudibleTrackIds(tracks: Track[]): Set<string> {
  const soloed = tracks.filter((t) => t.solo);
  if (soloed.length > 0) return new Set(soloed.map((t) => t.id));
  return new Set(tracks.filter((t) => !t.mute).map((t) => t.id));
}
