/**
 * engine-sync.ts — one-way bridge: store → AudioEngine. Subscribes to
 * the exact primitive fields the engine cares about (via Zustand's
 * `subscribeWithSelector`) so a change to any unrelated part of the
 * project (e.g. editing a step) never touches the engine.
 */

import { useProjectStore } from '../store/project-store';
import { audioEngine } from './audio-engine';

/** Finds the pattern the UI currently has selected, if any. */
function selectCurrentPattern(state: ReturnType<typeof useProjectStore.getState>) {
  return state.project.patterns.find((p) => p.id === state.currentPatternId);
}

/** Wires the store to the engine and pushes the current state once. Returns a cleanup fn. */
export function startEngineSync(): () => void {
  const state = useProjectStore.getState();
  audioEngine.setBpm(state.project.bpm);
  audioEngine.setSwing(state.project.swing);
  audioEngine.setMetronome(state.metronomeOn);
  audioEngine.setTracks(state.project.tracks);
  const initialPattern = selectCurrentPattern(state);
  if (initialPattern) audioEngine.setActivePattern(initialPattern);
  if (state.playing) audioEngine.play();

  const unsubscribers = [
    useProjectStore.subscribe(
      (s) => s.project.bpm,
      (bpm) => audioEngine.setBpm(bpm)
    ),
    useProjectStore.subscribe(
      (s) => s.project.swing,
      (swing) => audioEngine.setSwing(swing)
    ),
    useProjectStore.subscribe(
      (s) => s.playing,
      (playing) => (playing ? audioEngine.play() : audioEngine.stop())
    ),
    useProjectStore.subscribe(
      (s) => s.metronomeOn,
      (on) => audioEngine.setMetronome(on)
    ),
    useProjectStore.subscribe(
      (s) => s.project.tracks,
      (tracks) => audioEngine.setTracks(tracks)
    ),
    useProjectStore.subscribe(
      selectCurrentPattern,
      (pattern) => {
        if (pattern) audioEngine.setActivePattern(pattern);
      }
    ),
  ];

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}
