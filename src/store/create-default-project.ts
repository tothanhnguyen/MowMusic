/**
 * create-default-project.ts — the project a fresh session starts with:
 * 4 drum tracks (kick/snare/hihat-closed/clap) and 1 empty 16-step pattern.
 */

import type { DrumTrack, Pattern, Project, StepData } from './project-types';

const DEFAULT_PATTERN_LENGTH = 16;

function emptySteps(length: number): StepData[] {
  return Array.from({ length }, () => ({ active: false, velocity: 0.8 }));
}

function createDefaultDrumTracks(): DrumTrack[] {
  const specs: Array<{ id: string; name: string; color: string; drumType: DrumTrack['drumType'] }> = [
    { id: 'track-kick', name: 'Kick', color: 'var(--track-1)', drumType: 'kick' },
    { id: 'track-snare', name: 'Snare', color: 'var(--track-2)', drumType: 'snare' },
    { id: 'track-hihat', name: 'Hi-Hat', color: 'var(--track-3)', drumType: 'hihat-closed' },
    { id: 'track-clap', name: 'Clap', color: 'var(--track-4)', drumType: 'clap' },
  ];

  return specs.map((spec) => ({
    id: spec.id,
    name: spec.name,
    color: spec.color,
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    effects: [],
    kind: 'drum',
    drumType: spec.drumType,
    synthParams: {},
  }));
}

function createDefaultPattern(tracks: DrumTrack[]): Pattern {
  const steps: Record<string, StepData[]> = {};
  const notes: Record<string, []> = {};
  for (const track of tracks) {
    steps[track.id] = emptySteps(DEFAULT_PATTERN_LENGTH);
    notes[track.id] = [];
  }
  return {
    id: 'pattern-1',
    name: 'Pattern 1',
    length: DEFAULT_PATTERN_LENGTH,
    steps,
    notes,
  };
}

export function createDefaultProject(): Project {
  const tracks = createDefaultDrumTracks();
  const pattern = createDefaultPattern(tracks);

  return {
    id: 'project-1',
    name: 'Untitled Project',
    bpm: 120,
    swing: 0,
    tracks,
    patterns: [pattern],
    arrangement: [],
    masterEffects: [],
  };
}
