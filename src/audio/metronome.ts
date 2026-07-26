/**
 * metronome.ts — click track scheduled on the Transport, one short
 * Tone.Synth blip per quarter note. Downbeat (beat 1 of the bar) is
 * pitched higher than the other beats so the bar boundary is audible.
 */

import * as Tone from 'tone';

type Transport = ReturnType<typeof Tone.getTransport>;

const DOWNBEAT_FREQ = 1000;
const OFFBEAT_FREQ = 800;
const CLICK_DECAY_SEC = 0.05;
const BEATS_PER_BAR = 4;

export class Metronome {
  private readonly synth: Tone.Synth;
  private scheduleId: number | null = null;
  private beatIndex = 0;

  constructor() {
    this.synth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: CLICK_DECAY_SEC, sustain: 0, release: 0.01 },
    }).toDestination();
  }

  start(transport: Transport): void {
    if (this.scheduleId !== null) return;
    this.beatIndex = 0;
    this.scheduleId = transport.scheduleRepeat((time) => {
      const isDownbeat = this.beatIndex % BEATS_PER_BAR === 0;
      this.synth.triggerAttackRelease(isDownbeat ? DOWNBEAT_FREQ : OFFBEAT_FREQ, CLICK_DECAY_SEC, time);
      this.beatIndex += 1;
    }, '4n');
  }

  stop(): void {
    if (this.scheduleId === null) return;
    Tone.getTransport().clear(this.scheduleId);
    this.scheduleId = null;
  }

  get isRunning(): boolean {
    return this.scheduleId !== null;
  }

  dispose(): void {
    this.stop();
    this.synth.dispose();
  }
}
