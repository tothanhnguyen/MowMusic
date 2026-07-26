/**
 * synth-preset-factory.ts — builds a playable Tone.js voice from a
 * `SynthPresetId` + normalized knob params, per the recipes in
 * `synth-preset-recipes.ts`.
 *
 * Consumers (audio-engine, sequencer-scheduler) only see `PitchedInstrument`
 * — never a concrete Tone.js class — so swapping presets or Tone.js itself
 * doesn't ripple outward. The factory does NOT connect to the destination:
 * callers wire `.output` into whatever routing (mixer chain, offline render
 * context) is appropriate for the moment.
 */

import * as Tone from 'tone';
import {
  SYNTH_PRESET_RECIPES,
  type SynthPresetId,
  type SynthParams,
  type MonoSynthOptions,
  type BasicSynthOptions,
  type FMSynthOptions,
} from './synth-preset-recipes';

/** Instrument-agnostic surface every piano-roll voice exposes to the rest of the app. */
export interface PitchedInstrument {
  triggerNote(freq: number, durationSec: number, time: number, velocity: number): void;
  update(params: Record<string, number>): void;
  dispose(): void;
  /** Tone.ToneAudioNode, typed loosely so consumers outside src/audio don't need tone types. */
  readonly output: unknown;
}

/** Hard cap on PolySynth voices regardless of what a recipe requests (CPU budget, phase-03 risk notes). */
const MAX_POLYPHONY = 8;

const SYNTH_PARAM_KEYS = ['cutoff', 'attack', 'release'] as const;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clampParams(params: SynthParams): SynthParams {
  return {
    cutoff: clamp01(params.cutoff),
    attack: clamp01(params.attack),
    release: clamp01(params.release),
  };
}

/** Validates+narrows an arbitrary partial-update payload down to known, finite synth params. */
function pickSynthParams(input: Record<string, number>): Partial<SynthParams> {
  const picked: Partial<SynthParams> = {};
  for (const key of SYNTH_PARAM_KEYS) {
    const value = input[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      picked[key] = value;
    }
  }
  return picked;
}

/** A concretely-typed voice plus a closure that re-applies rebuilt recipe options to it. */
interface Voice {
  triggerAttackRelease(freq: number, durationSec: number, time: number, velocity: number): void;
  dispose(): void;
  applyParams(params: SynthParams): void;
  readonly node: unknown;
}

/**
 * Constructs the concrete Tone.js voice for a preset.
 *
 * NOTE: `SYNTH_PRESET_RECIPES[preset].buildOptions()` always returns the full
 * `SynthOptions` union (Mono | Basic | FM) regardless of preset — the FM-only
 * fields (`harmonicity`, `modulationIndex`) only really exist when `preset`
 * is `'keys'`. Per the recipe author, we narrow by `preset` id directly
 * rather than a structural check (e.g. `'harmonicity' in options`), since
 * that stays correct even if a future preset happens to reuse those field
 * names for something else.
 */
function buildVoice(preset: SynthPresetId, params: SynthParams): Voice {
  const recipe = SYNTH_PRESET_RECIPES[preset];

  switch (recipe.kind) {
    case 'MonoSynth': {
      const synth = new Tone.MonoSynth(recipe.buildOptions(params) as MonoSynthOptions);
      return {
        triggerAttackRelease: (freq, dur, time, vel) => {
          synth.triggerAttackRelease(freq, dur, time, vel);
        },
        dispose: () => synth.dispose(),
        applyParams: (p) => {
          synth.set(recipe.buildOptions(p) as MonoSynthOptions);
        },
        node: synth,
      };
    }

    case 'Synth': {
      const synth = new Tone.Synth(recipe.buildOptions(params) as BasicSynthOptions);
      return {
        triggerAttackRelease: (freq, dur, time, vel) => {
          synth.triggerAttackRelease(freq, dur, time, vel);
        },
        dispose: () => synth.dispose(),
        applyParams: (p) => {
          synth.set(recipe.buildOptions(p) as BasicSynthOptions);
        },
        node: synth,
      };
    }

    case 'PolySynth': {
      const maxPolyphony = Math.min(recipe.maxPolyphony ?? MAX_POLYPHONY, MAX_POLYPHONY);

      if (preset === 'keys') {
        const options = recipe.buildOptions(params) as FMSynthOptions;
        const synth = new Tone.PolySynth({ voice: Tone.FMSynth, maxPolyphony, options });
        return {
          triggerAttackRelease: (freq, dur, time, vel) => {
            synth.triggerAttackRelease(freq, dur, time, vel);
          },
          dispose: () => synth.dispose(),
          applyParams: (p) => {
            synth.set(recipe.buildOptions(p) as FMSynthOptions);
          },
          node: synth,
        };
      }

      const options = recipe.buildOptions(params) as BasicSynthOptions;
      const synth = new Tone.PolySynth({ voice: Tone.Synth, maxPolyphony, options });
      return {
        triggerAttackRelease: (freq, dur, time, vel) => {
          synth.triggerAttackRelease(freq, dur, time, vel);
        },
        dispose: () => synth.dispose(),
        applyParams: (p) => {
          synth.set(recipe.buildOptions(p) as BasicSynthOptions);
        },
        node: synth,
      };
    }
  }
}

/** Builds a `PitchedInstrument` for a synth preset. Caller owns routing (`.output`) and lifecycle (`.dispose()`). */
export function createSynthPreset(preset: SynthPresetId, params: SynthParams): PitchedInstrument {
  let current = clampParams(params);
  const voice = buildVoice(preset, current);

  return {
    triggerNote(freq, durationSec, time, velocity) {
      voice.triggerAttackRelease(freq, durationSec, time, velocity);
    },
    update(partial) {
      current = clampParams({ ...current, ...pickSynthParams(partial) });
      voice.applyParams(current);
    },
    dispose() {
      voice.dispose();
    },
    get output() {
      return voice.node;
    },
  };
}
