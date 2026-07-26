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

const STEP_SUBDIVISION = '16n';

export interface SequencerSchedulerDeps {
  getInstrument: (trackId: string) => DrumInstrument | undefined;
}

export class SequencerScheduler {
  private readonly transport = Tone.getTransport();
  private scheduleId: number | null = null;
  private pattern: Pattern | null = null;
  private tracks: Track[] = [];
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
   * Triggers every audible drum track's active step at `stepIndex % pattern.length`.
   * `time` must come straight from the scheduler callback (or a test) — never `Tone.now()`.
   */
  processStep(stepIndex: number, time: number): void {
    const pattern = this.pattern;
    if (!pattern) return;

    const index = ((stepIndex % pattern.length) + pattern.length) % pattern.length;
    const audibleIds = getAudibleTrackIds(this.tracks);

    for (const track of this.tracks) {
      if (track.kind !== 'drum' || !audibleIds.has(track.id)) continue;
      const step = pattern.steps[track.id]?.[index];
      if (!step?.active) continue;
      this.deps.getInstrument(track.id)?.trigger(time, step.velocity);
    }
  }

  dispose(): void {
    this.stop();
  }
}
