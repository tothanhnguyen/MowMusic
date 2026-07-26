/**
 * project-store.ts — Zustand store: single source of truth for project
 * state plus session-only UI/transport state. The audio engine never
 * reads this store directly; `engine-sync.ts` subscribes and pushes
 * diffs down (spec §3).
 */

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { createDefaultProject } from './create-default-project';
import type { Project } from './project-types';

export const BPM_MIN = 40;
export const BPM_MAX = 240;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type ActiveTab = 'pattern' | 'song';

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
}

export const useProjectStore = create<ProjectStoreState>()(
  subscribeWithSelector((set) => {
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
    };
  })
);
