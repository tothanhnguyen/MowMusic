/**
 * audio-engine.ts — facade over Tone.js. This is the ONLY layer allowed
 * to import 'tone' (spec §3): UI components must go through this class
 * or through `engine-sync.ts`, never touch Tone directly.
 *
 * The engine holds no project state itself — `engine-sync.ts` pushes
 * store values down to it one-way.
 */

import * as Tone from 'tone';
import { Metronome } from './metronome';

const DEFAULT_SWING_SUBDIVISION = '16n';

export class AudioEngine {
  private readonly transport = Tone.getTransport();
  private readonly metronome = new Metronome();
  private initialized = false;

  /** Unlocks the AudioContext. Must be called from a user-gesture handler. */
  async init(): Promise<void> {
    if (this.initialized) return;
    await Tone.start();
    this.transport.swingSubdivision = DEFAULT_SWING_SUBDIVISION;
    this.initialized = true;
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
    this.metronome.dispose();
    this.transport.cancel();
    this.transport.stop();
  }
}

export const audioEngine = new AudioEngine();
