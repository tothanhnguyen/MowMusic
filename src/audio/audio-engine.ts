/**
 * audio-engine.ts — facade over Tone.js. This is the ONLY layer allowed
 * to import 'tone' (spec §3): UI components must go through this class
 * or through `engine-sync.ts`, never touch Tone directly.
 *
 * The engine holds no project state itself — `engine-sync.ts` pushes
 * store values down to it one-way.
 */

import * as Tone from 'tone';
import { decodeAudioFile } from './decode-audio-file';
import { createDrumInstrument, resolveDrumParams, type DrumInstrument } from './instruments/drum-synth-factory';
import { createSamplerInstrument } from './instruments/sampler-instrument';
import { createSynthPreset, type PitchedInstrument } from './instruments/synth-preset-factory';
import type { SynthParams } from './instruments/synth-preset-recipes';
import { Metronome } from './metronome';
import { midiToFreq } from './note-math';
import { getSample } from '../persistence/sample-blob-storage';
import { SequencerScheduler } from './sequencer-scheduler';
import type { SamplerTrack, SynthTrack, Pattern, Track } from '../store/project-types';

const DEFAULT_SWING_SUBDIVISION = '16n';
/** Velocity used for a one-off preview trigger (click a track name/pad outside the transport). */
const PREVIEW_VELOCITY = 0.9;
/** Fixed duration for a piano-roll key preview trigger (click a key in `piano-keys-column`). */
const PREVIEW_NOTE_DURATION_SEC = 0.3;
/** Default synth param values (matches `synth-preset-factory`'s "0.5 is the recipe's default" convention). */
const DEFAULT_SYNTH_PARAM = 0.5;

/** Fills in any params missing from a synth track's `synthParams` with the recipe default. */
function resolveSynthParams(synthParams: Record<string, number>): SynthParams {
  return {
    cutoff: synthParams.cutoff ?? DEFAULT_SYNTH_PARAM,
    attack: synthParams.attack ?? DEFAULT_SYNTH_PARAM,
    release: synthParams.release ?? DEFAULT_SYNTH_PARAM,
  };
}

export class AudioEngine {
  private readonly transport = Tone.getTransport();
  private readonly metronome = new Metronome();
  private readonly drumInstruments = new Map<string, DrumInstrument>();
  /** Synth-track voices and sampler-track voices (both `PitchedInstrument`), keyed by track id. */
  private readonly pitchedInstruments = new Map<string, PitchedInstrument>();
  /** Signature (`sampleId:mode:rootNote`) of the sample currently loaded/loading per sampler track — avoids re-decoding on every unrelated `setTracks` diff. */
  private readonly samplerLoadSignatures = new Map<string, string>();
  private readonly scheduler = new SequencerScheduler({
    getInstrument: (trackId) => this.drumInstruments.get(trackId),
    getPitchedInstrument: (trackId) => this.pitchedInstruments.get(trackId),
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
   * for each new drum/synth/sampler track, pushes updated params into
   * existing ones, and disposes voices for tracks that were removed (no
   * leaks).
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

    const nextPitchedTrackIds = new Set(tracks.filter((t) => t.kind === 'synth' || t.kind === 'sampler').map((t) => t.id));
    for (const [trackId, instrument] of this.pitchedInstruments) {
      if (!nextPitchedTrackIds.has(trackId)) {
        instrument.dispose();
        this.pitchedInstruments.delete(trackId);
        this.samplerLoadSignatures.delete(trackId);
      }
    }

    for (const track of tracks) {
      if (track.kind === 'synth') this.syncSynthTrack(track);
      else if (track.kind === 'sampler') this.syncSamplerTrack(track);
    }

    this.scheduler.setTracks(tracks);
  }

  private syncSynthTrack(track: SynthTrack): void {
    const params = resolveSynthParams(track.synthParams);
    const existing = this.pitchedInstruments.get(track.id);
    if (existing) {
      existing.update({ ...params });
      return;
    }
    const instrument = createSynthPreset(track.preset, params);
    connectToDestination(instrument.output);
    this.pitchedInstruments.set(track.id, instrument);
  }

  /**
   * Sampler voices need an async decode from IndexedDB (spec §9: audio blobs
   * never live in the project state itself). `setTracks` stays synchronous —
   * this fires the load and lets it resolve later, guarded by `signature` so
   * a stale in-flight load can't clobber a newer one, and by
   * `samplerLoadSignatures` so an unrelated `setTracks` diff (e.g. a BPM
   * change re-pushing the same tracks array) doesn't re-decode every time.
   * This same path runs on the very first `setTracks` call after `init()`,
   * which is what makes an uploaded sample survive a page reload once
   * project persistence (phase 5) restores a project referencing it.
   */
  private syncSamplerTrack(track: SamplerTrack): void {
    if (!track.sampleId) {
      const existing = this.pitchedInstruments.get(track.id);
      if (existing) {
        existing.dispose();
        this.pitchedInstruments.delete(track.id);
      }
      this.samplerLoadSignatures.delete(track.id);
      return;
    }

    const signature = `${track.sampleId}:${track.mode}:${track.rootNote}`;
    if (this.samplerLoadSignatures.get(track.id) === signature) return;
    this.samplerLoadSignatures.set(track.id, signature);
    void this.loadSamplerInstrument(track.id, track.sampleId, track.mode, track.rootNote, signature);
  }

  private async loadSamplerInstrument(
    trackId: string,
    sampleId: string,
    mode: SamplerTrack['mode'],
    rootNote: number,
    signature: string
  ): Promise<void> {
    try {
      const record = await getSample(sampleId);
      if (!record) return;
      const buffer = await decodeAudioFile(await record.blob.arrayBuffer());
      // Bail if the track was reconfigured (or removed) while this decode was in flight.
      if (this.samplerLoadSignatures.get(trackId) !== signature) return;

      this.pitchedInstruments.get(trackId)?.dispose();
      const instrument = createSamplerInstrument({ buffer, mode, rootNote });
      connectToDestination(instrument.output);
      this.pitchedInstruments.set(trackId, instrument);
    } catch {
      // Decode/storage failure for an already-persisted sample: leave the track without a
      // live instrument rather than crashing playback. Upload-time validation
      // (`sample-drop-zone.tsx`) is the primary error-surfacing path (toast) for bad files.
    }
  }

  /** Mirrors the currently-active pattern for the scheduler to read on every 16th-note tick. */
  setActivePattern(pattern: Pattern): void {
    this.scheduler.setActivePattern(pattern);
  }

  /** One-shot preview trigger (e.g. clicking a track name), not tied to the transport grid. */
  previewDrum(trackId: string): void {
    this.drumInstruments.get(trackId)?.trigger(Tone.now(), PREVIEW_VELOCITY);
  }

  /** One-shot preview trigger for a piano-roll key click (synth or pitched-sampler track). */
  previewNote(trackId: string, pitch: number): void {
    this.pitchedInstruments.get(trackId)?.triggerNote(midiToFreq(pitch), PREVIEW_NOTE_DURATION_SEC, Tone.now(), PREVIEW_VELOCITY);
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
    this.scheduler.setBpm(bpm);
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
    for (const instrument of this.pitchedInstruments.values()) instrument.dispose();
    this.pitchedInstruments.clear();
    this.samplerLoadSignatures.clear();
    this.metronome.dispose();
    this.transport.cancel();
    this.transport.stop();
  }
}

/** Wires a `PitchedInstrument`'s output into the master bus. Cast is safe: every `PitchedInstrument.output` is a Tone.js node — see `synth-preset-factory.ts`/`sampler-instrument.ts`. */
function connectToDestination(output: unknown): void {
  (output as Tone.ToneAudioNode).toDestination();
}

export const audioEngine = new AudioEngine();
