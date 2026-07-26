/**
 * sequencer-scheduler.ts — drives drum playback off the Tone.js
 * Transport. Registers a single `scheduleRepeat('16n')` callback (never
 * per-step `setTimeout`s) and reads the *current* pattern/track mirror
 * on every tick, so toggling a step or switching patterns while playing
 * takes effect immediately without rescheduling anything.
 *
 * `processStep` is exposed separately from the scheduling wiring so it
 * can be unit tested without a running AudioContext/Transport.
 */

import * as Tone from 'tone';
import { getAudibleTrackIds } from '../store/pattern-mutations';
import type { Pattern, Track } from '../store/project-types';
import type { DrumInstrument } from './instruments/drum-synth-factory';
import type { PitchedInstrument } from './instruments/synth-preset-factory';
import { midiToFreq, stepsToSeconds } from './note-math';

const STEP_SUBDIVISION = '16n';

export interface SequencerSchedulerDeps {
  getInstrument: (trackId: string) => DrumInstrument | undefined;
  /** Synth/sampler voices — piano-roll notes (and one-shot sampler step hits) trigger through this. */
  getPitchedInstrument?: (trackId: string) => PitchedInstrument | undefined;
}

/** Default project BPM (matches `create-default-project.ts`) until `setBpm` is called. */
const DEFAULT_BPM = 120;

export class SequencerScheduler {
  private readonly transport = Tone.getTransport();
  private scheduleId: number | null = null;
  private pattern: Pattern | null = null;
  private tracks: Track[] = [];
  /**
   * Mirrored (not read live from `this.transport.bpm.value`) for the same reason patterns/tracks
   * are mirrored: `processStep` must stay unit-testable without a real AudioContext, and
   * `Transport.bpm` is unavailable under Vitest's node environment.
   */
  private bpm = DEFAULT_BPM;
  private readonly deps: SequencerSchedulerDeps;

  constructor(deps: SequencerSchedulerDeps) {
    this.deps = deps;
  }

  setActivePattern(pattern: Pattern): void {
    this.pattern = pattern;
  }

  setTracks(tracks: Track[]): void {
    this.tracks = tracks;
  }

  /** Mirrors the project BPM so note-duration math (`stepsToSeconds`) stays correct. */
  setBpm(bpm: number): void {
    this.bpm = bpm;
  }

  /** Registers the recurring 16th-note callback. Idempotent — calling twice is a no-op. */
  start(): void {
    if (this.scheduleId !== null) return;
    this.scheduleId = this.transport.scheduleRepeat((time) => {
      const sixteenthTicks = this.transport.PPQ / 4;
      const stepIndex = Math.round(this.transport.ticks / sixteenthTicks);
      this.processStep(stepIndex, time);
    }, STEP_SUBDIVISION);
  }

  stop(): void {
    if (this.scheduleId === null) return;
    this.transport.clear(this.scheduleId);
    this.scheduleId = null;
  }

  /**
   * Triggers every audible track's active step/note at `stepIndex % pattern.length`.
   * `time` must come straight from the scheduler callback (or a test) — never `Tone.now()`.
   *
   * Drum tracks and one-shot sampler tracks read `pattern.steps` (drum-style hit per active
   * step). Synth tracks and pitched sampler tracks read `pattern.notes` — a note only fires on
   * the step it *starts* on; its duration is passed straight to `triggerNote` (clamped so a note
   * drawn past the pattern's end gets cut off, not wrapped — KISS per phase-03 notes).
   */
  processStep(stepIndex: number, time: number): void {
    const pattern = this.pattern;
    if (!pattern) return;

    const index = ((stepIndex % pattern.length) + pattern.length) % pattern.length;
    const audibleIds = getAudibleTrackIds(this.tracks);
    const bpm = this.bpm;

    for (const track of this.tracks) {
      if (!audibleIds.has(track.id)) continue;

      if (track.kind === 'drum') {
        const step = pattern.steps[track.id]?.[index];
        if (step?.active) this.deps.getInstrument(track.id)?.trigger(time, step.velocity);
        continue;
      }

      if (track.kind === 'sampler' && track.mode === 'one-shot') {
        const step = pattern.steps[track.id]?.[index];
        if (step?.active) this.deps.getPitchedInstrument?.(track.id)?.triggerNote(0, 0, time, step.velocity);
        continue;
      }

      if (track.kind === 'synth' || (track.kind === 'sampler' && track.mode === 'pitched')) {
        const notes = pattern.notes[track.id];
        if (!notes) continue;
        const instrument = this.deps.getPitchedInstrument?.(track.id);
        if (!instrument) continue;
        for (const note of notes) {
          if (note.startStep !== index) continue;
          const durationSteps = Math.min(note.duration, pattern.length - note.startStep);
          instrument.triggerNote(midiToFreq(note.pitch), stepsToSeconds(durationSteps, bpm), time, note.velocity);
        }
      }
    }
  }

  dispose(): void {
    this.stop();
  }
}
