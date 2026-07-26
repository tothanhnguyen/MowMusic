/**
 * audio-engine.ts — facade over Tone.js. This is the ONLY layer allowed
 * to import 'tone' (spec §3): UI components must go through this class
 * or through `engine-sync.ts`, never touch Tone directly.
 *
 * The engine holds no project state itself — `engine-sync.ts` pushes
 * store values down to it one-way.
 */

import * as Tone from 'tone';
import { createDrumInstrument, resolveDrumParams, type DrumInstrument } from './instruments/drum-synth-factory';
import { Metronome } from './metronome';
import { SequencerScheduler } from './sequencer-scheduler';
import type { Pattern, Track } from '../store/project-types';

const DEFAULT_SWING_SUBDIVISION = '16n';
/** Velocity used for a one-off preview trigger (click a track name/pad outside the transport). */
const PREVIEW_VELOCITY = 0.9;

export class AudioEngine {
  private readonly transport = Tone.getTransport();
  private readonly metronome = new Metronome();
  private readonly drumInstruments = new Map<string, DrumInstrument>();
  private readonly scheduler = new SequencerScheduler({
    getInstrument: (trackId) => this.drumInstruments.get(trackId),
  });
  private initialized = false;

  /** Unlocks the AudioContext. Must be called from a user-gesture handler. */
  async init(): Promise<void> {
    if (this.initialized) return;
    await Tone.start();
    this.transport.swingSubdivision = DEFAULT_SWING_SUBDIVISION;
    this.scheduler.start();
    this.initialized = true;
  }

  /**
   * Diffs `tracks` against the currently-live instruments: creates a voice
   * for each new drum track, pushes updated params into existing ones, and
   * disposes voices for tracks that were removed (no leaks).
   */
  setTracks(tracks: Track[]): void {
    const nextDrumTrackIds = new Set(tracks.filter((t) => t.kind === 'drum').map((t) => t.id));

    for (const [trackId, instrument] of this.drumInstruments) {
      if (!nextDrumTrackIds.has(trackId)) {
        instrument.dispose();
        this.drumInstruments.delete(trackId);
      }
    }

    for (const track of tracks) {
      if (track.kind !== 'drum') continue;
      const params = resolveDrumParams(track.synthParams);
      const existing = this.drumInstruments.get(track.id);
      if (existing) {
        existing.update(params);
      } else {
        this.drumInstruments.set(track.id, createDrumInstrument(track.drumType, params));
      }
    }

    this.scheduler.setTracks(tracks);
  }

  /** Mirrors the currently-active pattern for the scheduler to read on every 16th-note tick. */
  setActivePattern(pattern: Pattern): void {
    this.scheduler.setActivePattern(pattern);
  }

  /** One-shot preview trigger (e.g. clicking a track name), not tied to the transport grid. */
  previewDrum(trackId: string): void {
    this.drumInstruments.get(trackId)?.trigger(Tone.now(), PREVIEW_VELOCITY);
  }

  play(): void {
    this.transport.start();
  }

  /** Stops playback and returns the playhead to the start of the pattern/song. */
  stop(): void {
    this.transport.stop();
    this.transport.position = 0;
  }

  setBpm(bpm: number): void {
    this.transport.bpm.value = bpm;
  }

  setSwing(v: number): void {
    this.transport.swing = v;
  }

  setMetronome(on: boolean): void {
    if (on) {
      this.metronome.start(this.transport);
    } else {
      this.metronome.stop();
    }
  }

  /** Playhead position in sixteenth notes, read once per animation frame by the UI. */
  get positionSixteenths(): number {
    const sixteenthTicks = this.transport.PPQ / 4;
    return this.transport.ticks / sixteenthTicks;
  }

  dispose(): void {
    this.scheduler.dispose();
    for (const instrument of this.drumInstruments.values()) instrument.dispose();
    this.drumInstruments.clear();
    this.metronome.dispose();
    this.transport.cancel();
    this.transport.stop();
  }
}

export const audioEngine = new AudioEngine();
