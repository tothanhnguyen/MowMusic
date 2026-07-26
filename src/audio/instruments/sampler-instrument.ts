/**
 * sampler-instrument.ts — wraps an uploaded audio buffer as a playable
 * `PitchedInstrument`, matching the same interface synth presets expose
 * (see `synth-preset-factory.ts`) so the scheduler/piano-roll don't need to
 * special-case sampler tracks.
 *
 * pitched  → Tone.Sampler keyed at a single root note; Tone re-pitches other
 *            notes relative to it.
 * one-shot → Tone.Player; ignores pitch entirely and restarts from the top
 *            on every trigger (drum-style hit on the step grid).
 */

import * as Tone from 'tone';
import { gainToDb } from 'tone';
import type { PitchedInstrument } from './synth-preset-factory';

export type SamplerMode = 'pitched' | 'one-shot';

export interface SamplerInstrumentConfig {
  buffer: AudioBuffer;
  mode: SamplerMode;
  /** MIDI note the sample was recorded at. Only used in 'pitched' mode. Defaults to 60 (C4). */
  rootNote?: number;
}

const DEFAULT_ROOT_NOTE = 60;
/** Floor so velocity 0 doesn't produce -Infinity dB. */
const MIN_VELOCITY = 0.0001;

function createPitchedSampler(buffer: AudioBuffer, rootNote: number): PitchedInstrument {
  const sampler = new Tone.Sampler({ urls: { [rootNote]: buffer } });

  return {
    triggerNote(freq, durationSec, time, velocity) {
      sampler.triggerAttackRelease(freq, durationSec, time, velocity);
    },
    update() {
      // No runtime-adjustable params for a pitched sample yet; root note is
      // fixed at creation (changing it means re-creating the instrument).
    },
    dispose() {
      sampler.dispose();
    },
    get output() {
      return sampler;
    },
  };
}

function createOneShotPlayer(buffer: AudioBuffer): PitchedInstrument {
  const player = new Tone.Player(buffer);

  return {
    triggerNote(_freq, _durationSec, time, velocity) {
      // One-shot ignores pitch/duration entirely: ties velocity to output
      // gain and restarts playback from the beginning, drum-hit style.
      player.volume.value = gainToDb(Math.max(velocity, MIN_VELOCITY));
      player.restart(time);
    },
    update() {
      // No runtime-adjustable params for a one-shot sample.
    },
    dispose() {
      player.dispose();
    },
    get output() {
      return player;
    },
  };
}

/** Builds a `PitchedInstrument` from a decoded sample buffer. Caller owns routing and lifecycle. */
export function createSamplerInstrument(cfg: SamplerInstrumentConfig): PitchedInstrument {
  if (cfg.mode === 'pitched') {
    return createPitchedSampler(cfg.buffer, cfg.rootNote ?? DEFAULT_ROOT_NOTE);
  }
  return createOneShotPlayer(cfg.buffer);
}
