/**
 * drum-synth-factory.ts — turns a `DrumRecipe` (pure data) into a live
 * Tone.js voice. This is the only place that actually constructs
 * MembraneSynth/NoiseSynth nodes for drums; everything above it
 * (scheduler, store, UI) only ever talks to the `DrumInstrument`
 * interface, never Tone.js directly.
 */

import * as Tone from 'tone';
import {
  DRUM_RECIPES,
  type DrumParams,
  type DrumType,
  type MembraneSynthOptions,
  type NoiseSynthOptions,
} from './drum-recipes';

const DEFAULT_PARAM = 0.5;

/** Fills in any params missing from a track's `synthParams` with the recipe default. */
export function resolveDrumParams(synthParams: Record<string, number>): DrumParams {
  return {
    pitch: synthParams.pitch ?? DEFAULT_PARAM,
    decay: synthParams.decay ?? DEFAULT_PARAM,
    tone: synthParams.tone ?? DEFAULT_PARAM,
  };
}

/** Live instrument wired from a `DrumRecipe`. `time` always comes from the scheduler callback. */
export interface DrumInstrument {
  trigger(time: number, velocity: number): void;
  update(params: DrumParams): void;
  dispose(): void;
}

function envelopeDuration(envelope: { decay: number; release: number }): number {
  return envelope.decay + envelope.release;
}

/** Kick/808 — pitch-drop MembraneSynth. */
class MembraneDrumInstrument implements DrumInstrument {
  private readonly synth: Tone.MembraneSynth;
  private readonly buildOptions: (params: DrumParams) => MembraneSynthOptions;
  private options: MembraneSynthOptions;

  constructor(buildOptions: (params: DrumParams) => MembraneSynthOptions, initialParams: DrumParams) {
    this.buildOptions = buildOptions;
    this.options = buildOptions(initialParams);
    this.synth = new Tone.MembraneSynth({
      pitchDecay: this.options.pitchDecay,
      octaves: this.options.octaves,
      oscillator: this.options.oscillator,
      envelope: this.options.envelope,
    }).toDestination();
  }

  trigger(time: number, velocity: number): void {
    this.synth.triggerAttackRelease(this.options.baseFrequency, envelopeDuration(this.options.envelope), time, velocity);
  }

  update(params: DrumParams): void {
    this.options = this.buildOptions(params);
    this.synth.set({
      pitchDecay: this.options.pitchDecay,
      octaves: this.options.octaves,
      oscillator: this.options.oscillator,
      envelope: this.options.envelope,
    });
  }

  dispose(): void {
    this.synth.dispose();
  }
}

/** Snare/hihat/clap — filtered NoiseSynth, plus optional body tone / micro-burst repeat. */
class NoiseDrumInstrument implements DrumInstrument {
  private readonly noise: Tone.NoiseSynth;
  private readonly filter: Tone.Filter;
  private bodySynth: Tone.Synth | null = null;
  private readonly buildOptions: (params: DrumParams) => NoiseSynthOptions;
  private options: NoiseSynthOptions;

  constructor(buildOptions: (params: DrumParams) => NoiseSynthOptions, initialParams: DrumParams) {
    this.buildOptions = buildOptions;
    this.options = buildOptions(initialParams);
    this.filter = new Tone.Filter(this.options.filter.frequency, this.options.filter.type).toDestination();
    this.filter.Q.value = this.options.filter.Q;
    this.noise = new Tone.NoiseSynth({ noise: { type: this.options.noiseType }, envelope: this.options.envelope }).connect(
      this.filter
    );
    this.syncBodySynth();
  }

  /** Creates/updates/tears down the secondary body-tone voice (snare only) to match `this.options`. */
  private syncBodySynth(): void {
    const body = this.options.body;
    if (!body) {
      this.bodySynth?.dispose();
      this.bodySynth = null;
      return;
    }
    if (!this.bodySynth) {
      this.bodySynth = new Tone.Synth({ envelope: body.envelope }).toDestination();
    } else {
      this.bodySynth.set({ envelope: body.envelope });
    }
  }

  trigger(time: number, velocity: number): void {
    const duration = envelopeDuration(this.options.envelope);
    const burst = this.options.burst;

    if (burst) {
      for (let i = 0; i < burst.count; i += 1) {
        this.noise.triggerAttackRelease(duration, time + i * burst.spacingSeconds, velocity);
      }
    } else {
      this.noise.triggerAttackRelease(duration, time, velocity);
    }

    const body = this.options.body;
    if (body && this.bodySynth) {
      this.bodySynth.triggerAttackRelease(body.frequency, envelopeDuration(body.envelope), time, velocity);
    }
  }

  update(params: DrumParams): void {
    this.options = this.buildOptions(params);
    this.noise.set({ noise: { type: this.options.noiseType }, envelope: this.options.envelope });
    this.filter.frequency.value = this.options.filter.frequency;
    this.filter.Q.value = this.options.filter.Q;
    this.filter.type = this.options.filter.type;
    this.syncBodySynth();
  }

  dispose(): void {
    this.noise.dispose();
    this.filter.dispose();
    this.bodySynth?.dispose();
  }
}

/**
 * Creates the Tone.js voice(s) for a drum type at the given initial params.
 * `update()` re-runs the recipe's `buildOptions` and pushes the result into
 * the already-built Tone nodes (no rebuild) so params can change live while
 * a pattern is playing.
 */
export function createDrumInstrument(type: DrumType, params: DrumParams): DrumInstrument {
  const recipe = DRUM_RECIPES[type];

  if (recipe.kind === 'MembraneSynth') {
    return new MembraneDrumInstrument((p) => recipe.buildOptions(p) as MembraneSynthOptions, params);
  }
  return new NoiseDrumInstrument((p) => recipe.buildOptions(p) as NoiseSynthOptions, params);
}
