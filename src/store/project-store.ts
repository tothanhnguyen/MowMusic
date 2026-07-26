/**
 * project-store.ts — Zustand store: single source of truth for project
 * state plus session-only UI/transport state. The audio engine never
 * reads this store directly; `engine-sync.ts` subscribes and pushes
 * diffs down (spec §3).
 */

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { createDefaultProject } from './create-default-project';
import {
  clamp,
  clamp01,
  clampMidi,
  clonePatternBody,
  createDrumTrack,
  createEmptyPattern,
  createSamplerTrack,
  createSynthTrack,
  emptySteps,
  generateId,
  getAudibleTrackIds as getAudibleTrackIdsPure,
  MAX_DRUM_TRACKS,
  nextTrackColor,
  notesOverlap,
  omitKey,
  resizePatternSteps,
  truncateName,
} from './pattern-mutations';
import type { Note, Project, SamplerMode, SynthPresetId, DrumType, Track } from './project-types';

export const BPM_MIN = 40;
export const BPM_MAX = 240;
export { MAX_DRUM_TRACKS };
/** Re-exported pure selector: `getAudibleTrackIds(tracks)` — usable both as a
 * Zustand selector and directly by the audio engine's scheduler. */
export const getAudibleTrackIds = getAudibleTrackIdsPure;

export type ActiveTab = 'pattern' | 'song';
export type DrumParamName = 'pitch' | 'decay' | 'tone';
export type SynthParamName = 'cutoff' | 'attack' | 'release';

export interface SamplerConfigInput {
  sampleId?: string | null;
  mode: SamplerMode;
  rootNote?: number;
}

export interface ProjectStoreState {
  project: Project;
  /** Session-only transport/UI state — not part of the serialized project. */
  playing: boolean;
  metronomeOn: boolean;
  currentPatternId: string;
  activeTab: ActiveTab;
  /** True once `Tone.start()` has resolved after a user gesture. */
  audioReady: boolean;

  setBpm: (bpm: number) => void;
  setSwing: (swing: number) => void;
  setPlaying: (playing: boolean) => void;
  setMetronome: (on: boolean) => void;
  setAudioReady: (ready: boolean) => void;
  setActiveTab: (tab: ActiveTab) => void;
  setCurrentPatternId: (id: string) => void;

  toggleStep: (patternId: string, trackId: string, stepIndex: number) => void;
  setStepVelocity: (patternId: string, trackId: string, stepIndex: number, velocity: number) => void;

  addPattern: () => string;
  duplicatePattern: (id: string) => string;
  deletePattern: (id: string) => void;
  renamePattern: (id: string, name: string) => void;
  setPatternLength: (id: string, length: 16 | 32) => void;

  addDrumTrack: (drumType: DrumType) => string;
  removeTrack: (id: string) => void;
  setDrumParam: (trackId: string, param: DrumParamName, value: number) => void;
  toggleMute: (trackId: string) => void;
  toggleSolo: (trackId: string) => void;

  addNote: (patternId: string, trackId: string, note: Omit<Note, 'id'>) => string;
  moveNote: (patternId: string, trackId: string, noteId: string, dPitch: number, dStep: number) => void;
  resizeNote: (patternId: string, trackId: string, noteId: string, duration: number) => void;
  deleteNote: (patternId: string, trackId: string, noteId: string) => void;
  setNoteVelocity: (patternId: string, trackId: string, noteId: string, velocity: number) => void;

  addSynthTrack: (preset: SynthPresetId) => string;
  addSamplerTrack: () => string;
  setSynthParam: (trackId: string, param: SynthParamName, value: number) => void;
  setSamplerConfig: (trackId: string, cfg: SamplerConfigInput) => void;
}

export const useProjectStore = create<ProjectStoreState>()(
  subscribeWithSelector((set, get) => {
    const defaultProject = createDefaultProject();

    return {
      project: defaultProject,
      playing: false,
      metronomeOn: false,
      currentPatternId: defaultProject.patterns[0].id,
      activeTab: 'pattern',
      audioReady: false,

      setBpm: (bpm) =>
        set((state) => ({
          project: { ...state.project, bpm: clamp(bpm, BPM_MIN, BPM_MAX) },
        })),

      setSwing: (swing) =>
        set((state) => ({
          project: { ...state.project, swing: clamp(swing, 0, 1) },
        })),

      setPlaying: (playing) => set({ playing }),

      setMetronome: (on) => set({ metronomeOn: on }),

      setAudioReady: (ready) => set({ audioReady: ready }),

      setActiveTab: (tab) => set({ activeTab: tab }),

      setCurrentPatternId: (id) => set({ currentPatternId: id }),

      toggleStep: (patternId, trackId, stepIndex) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) => {
              if (pattern.id !== patternId) return pattern;
              const steps = pattern.steps[trackId];
              if (!steps || stepIndex < 0 || stepIndex >= steps.length) return pattern;
              const nextSteps = steps.map((step, i) => (i === stepIndex ? { ...step, active: !step.active } : step));
              return { ...pattern, steps: { ...pattern.steps, [trackId]: nextSteps } };
            }),
          },
        })),

      setStepVelocity: (patternId, trackId, stepIndex, velocity) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) => {
              if (pattern.id !== patternId) return pattern;
              const steps = pattern.steps[trackId];
              if (!steps || stepIndex < 0 || stepIndex >= steps.length) return pattern;
              const nextSteps = steps.map((step, i) =>
                i === stepIndex ? { active: true, velocity: clamp01(velocity) } : step
              );
              return { ...pattern, steps: { ...pattern.steps, [trackId]: nextSteps } };
            }),
          },
        })),

      addPattern: () => {
        const id = generateId('pattern');
        set((state) => {
          const pattern = createEmptyPattern(id, `Pattern ${state.project.patterns.length + 1}`, state.project.tracks);
          return {
            project: { ...state.project, patterns: [...state.project.patterns, pattern] },
            currentPatternId: id,
          };
        });
        return id;
      },

      duplicatePattern: (id) => {
        const newId = generateId('pattern');
        set((state) => {
          const index = state.project.patterns.findIndex((p) => p.id === id);
          if (index === -1) return state;
          const source = state.project.patterns[index];
          const cloned = {
            id: newId,
            name: truncateName(`${source.name} copy`),
            length: source.length,
            ...clonePatternBody(source),
          };
          const patterns = [...state.project.patterns];
          patterns.splice(index + 1, 0, cloned);
          return { project: { ...state.project, patterns }, currentPatternId: newId };
        });
        return newId;
      },

      deletePattern: (id) =>
        set((state) => {
          if (state.project.patterns.length <= 1) return state; // always keep >= 1 pattern
          const patterns = state.project.patterns.filter((p) => p.id !== id);
          const currentPatternId = state.currentPatternId === id ? patterns[0].id : state.currentPatternId;
          return { project: { ...state.project, patterns }, currentPatternId };
        }),

      renamePattern: (id, name) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((p) => (p.id === id ? { ...p, name: truncateName(name) } : p)),
          },
        })),

      setPatternLength: (id, length) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) =>
              pattern.id === id && pattern.length !== length
                ? { ...pattern, length, ...resizePatternSteps(pattern, length) }
                : pattern
            ),
          },
        })),

      addDrumTrack: (drumType) => {
        const drumTrackCount = get().project.tracks.filter((t) => t.kind === 'drum').length;
        if (drumTrackCount >= MAX_DRUM_TRACKS) return '';

        const id = generateId('track');
        set((state) => {
          const track = createDrumTrack(id, drumType, nextTrackColor(state.project.tracks.length));
          const patterns = state.project.patterns.map((pattern) => ({
            ...pattern,
            steps: { ...pattern.steps, [id]: emptySteps(pattern.length) },
            notes: { ...pattern.notes, [id]: [] },
          }));
          return { project: { ...state.project, tracks: [...state.project.tracks, track], patterns } };
        });
        return id;
      },

      removeTrack: (id) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.filter((t) => t.id !== id),
            patterns: state.project.patterns.map((pattern) => ({
              ...pattern,
              steps: omitKey(pattern.steps, id),
              notes: omitKey(pattern.notes, id),
            })),
          },
        })),

      setDrumParam: (trackId, param, value) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.map((t): Track =>
              t.id === trackId && t.kind === 'drum'
                ? { ...t, synthParams: { ...t.synthParams, [param]: clamp01(value) } }
                : t
            ),
          },
        })),

      toggleMute: (trackId) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.map((t) => (t.id === trackId ? { ...t, mute: !t.mute } : t)),
          },
        })),

      toggleSolo: (trackId) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.map((t) => (t.id === trackId ? { ...t, solo: !t.solo } : t)),
          },
        })),

      addNote: (patternId, trackId, note) => {
        let newId = '';
        set((state) => {
          const pattern = state.project.patterns.find((p) => p.id === patternId);
          if (!pattern) return state;

          const startStep = clamp(Math.round(note.startStep), 0, Math.max(0, pattern.length - 1));
          const duration = clamp(Math.round(note.duration), 1, pattern.length - startStep);
          const candidate = { pitch: clampMidi(note.pitch), startStep, duration, velocity: clamp01(note.velocity) };

          const existing = pattern.notes[trackId] ?? [];
          if (existing.some((n) => notesOverlap(n, candidate))) return state; // reject: same pitch, overlapping range

          newId = generateId('note');
          const nextNotes = [...existing, { id: newId, ...candidate }];
          return {
            project: {
              ...state.project,
              patterns: state.project.patterns.map((p) =>
                p.id === patternId ? { ...p, notes: { ...p.notes, [trackId]: nextNotes } } : p
              ),
            },
          };
        });
        return newId;
      },

      moveNote: (patternId, trackId, noteId, dPitch, dStep) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) => {
              if (pattern.id !== patternId) return pattern;
              const notes = pattern.notes[trackId];
              const note = notes?.find((n) => n.id === noteId);
              if (!notes || !note) return pattern;

              const pitch = clampMidi(note.pitch + dPitch);
              const startStep = clamp(note.startStep + dStep, 0, Math.max(0, pattern.length - note.duration));
              const nextNotes = notes.map((n) => (n.id === noteId ? { ...n, pitch, startStep } : n));
              return { ...pattern, notes: { ...pattern.notes, [trackId]: nextNotes } };
            }),
          },
        })),

      resizeNote: (patternId, trackId, noteId, duration) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) => {
              if (pattern.id !== patternId) return pattern;
              const notes = pattern.notes[trackId];
              const note = notes?.find((n) => n.id === noteId);
              if (!notes || !note) return pattern;

              const nextDuration = clamp(Math.round(duration), 1, pattern.length - note.startStep);
              const nextNotes = notes.map((n) => (n.id === noteId ? { ...n, duration: nextDuration } : n));
              return { ...pattern, notes: { ...pattern.notes, [trackId]: nextNotes } };
            }),
          },
        })),

      deleteNote: (patternId, trackId, noteId) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) =>
              pattern.id === patternId
                ? { ...pattern, notes: { ...pattern.notes, [trackId]: (pattern.notes[trackId] ?? []).filter((n) => n.id !== noteId) } }
                : pattern
            ),
          },
        })),

      setNoteVelocity: (patternId, trackId, noteId, velocity) =>
        set((state) => ({
          project: {
            ...state.project,
            patterns: state.project.patterns.map((pattern) => {
              if (pattern.id !== patternId) return pattern;
              const notes = pattern.notes[trackId];
              if (!notes) return pattern;
              const nextNotes = notes.map((n) => (n.id === noteId ? { ...n, velocity: clamp01(velocity) } : n));
              return { ...pattern, notes: { ...pattern.notes, [trackId]: nextNotes } };
            }),
          },
        })),

      addSynthTrack: (preset) => {
        const id = generateId('track');
        set((state) => {
          const track = createSynthTrack(id, preset, nextTrackColor(state.project.tracks.length));
          const patterns = state.project.patterns.map((pattern) => ({
            ...pattern,
            steps: { ...pattern.steps, [id]: emptySteps(pattern.length) },
            notes: { ...pattern.notes, [id]: [] },
          }));
          return { project: { ...state.project, tracks: [...state.project.tracks, track], patterns } };
        });
        return id;
      },

      addSamplerTrack: () => {
        const id = generateId('track');
        set((state) => {
          const track = createSamplerTrack(id, nextTrackColor(state.project.tracks.length));
          const patterns = state.project.patterns.map((pattern) => ({
            ...pattern,
            steps: { ...pattern.steps, [id]: emptySteps(pattern.length) },
            notes: { ...pattern.notes, [id]: [] },
          }));
          return { project: { ...state.project, tracks: [...state.project.tracks, track], patterns } };
        });
        return id;
      },

      setSynthParam: (trackId, param, value) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.map((t): Track =>
              t.id === trackId && t.kind === 'synth'
                ? { ...t, synthParams: { ...t.synthParams, [param]: clamp01(value) } }
                : t
            ),
          },
        })),

      setSamplerConfig: (trackId, cfg) =>
        set((state) => ({
          project: {
            ...state.project,
            tracks: state.project.tracks.map((t): Track => {
              if (t.id !== trackId || t.kind !== 'sampler') return t;
              return {
                ...t,
                sampleId: cfg.sampleId !== undefined ? cfg.sampleId : t.sampleId,
                mode: cfg.mode,
                rootNote: cfg.rootNote !== undefined ? clampMidi(cfg.rootNote) : t.rootNote,
              };
            }),
          },
        })),
    };
  })
);
