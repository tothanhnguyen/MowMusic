import { describe, expect, it, vi } from 'vitest';
import { SequencerScheduler } from '../src/audio/sequencer-scheduler';
import type { DrumInstrument } from '../src/audio/instruments/drum-synth-factory';
import type { PitchedInstrument } from '../src/audio/instruments/synth-preset-factory';
import type { DrumTrack, Note, Pattern, SamplerTrack, StepData, SynthTrack } from '../src/store/project-types';

function makeTrack(overrides: Partial<DrumTrack> = {}): DrumTrack {
  return {
    id: overrides.id ?? 'track-kick',
    name: 'Kick',
    color: 'var(--track-1)',
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    effects: [],
    kind: 'drum',
    drumType: 'kick',
    synthParams: {},
    ...overrides,
  };
}

function makeSynthTrack(overrides: Partial<SynthTrack> = {}): SynthTrack {
  return {
    id: overrides.id ?? 'track-synth',
    name: 'Lead',
    color: 'var(--track-2)',
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    effects: [],
    kind: 'synth',
    preset: 'lead',
    synthParams: {},
    ...overrides,
  };
}

function makeSamplerTrack(overrides: Partial<SamplerTrack> = {}): SamplerTrack {
  return {
    id: overrides.id ?? 'track-sampler',
    name: 'Sampler',
    color: 'var(--track-3)',
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    effects: [],
    kind: 'sampler',
    sampleId: 'sample-1',
    mode: 'one-shot',
    rootNote: 60,
    playbackParams: {},
    ...overrides,
  };
}

function makeSteps(length: number, activeIndexes: number[]): StepData[] {
  return Array.from({ length }, (_, i) => ({ active: activeIndexes.includes(i), velocity: 0.8 }));
}

function makeNote(overrides: Partial<Note> = {}): Note {
  return { id: 'note-1', pitch: 60, startStep: 0, duration: 4, velocity: 0.8, ...overrides };
}

function makePattern(steps: Record<string, StepData[]>, length = 16, notes: Record<string, Note[]> = {}): Pattern {
  return { id: 'pattern-1', name: 'Pattern 1', length, steps, notes };
}

function makeMockInstrument(): DrumInstrument {
  return { trigger: vi.fn(), update: vi.fn(), dispose: vi.fn() };
}

function makeMockPitchedInstrument(): PitchedInstrument {
  return { triggerNote: vi.fn(), update: vi.fn(), dispose: vi.fn(), output: {} };
}

describe('SequencerScheduler.processStep', () => {
  it('triggers a track exactly on its active steps over one bar', () => {
    const kick = makeTrack({ id: 'kick' });
    const kickInstrument = makeMockInstrument();
    const scheduler = new SequencerScheduler({
      getInstrument: (id) => (id === 'kick' ? kickInstrument : undefined),
    });

    scheduler.setTracks([kick]);
    scheduler.setActivePattern(makePattern({ kick: makeSteps(16, [0, 4, 8, 12]) }));

    for (let step = 0; step < 16; step += 1) {
      scheduler.processStep(step, step * 0.1);
    }

    const mockTrigger = kickInstrument.trigger as ReturnType<typeof vi.fn>;
    expect(mockTrigger).toHaveBeenCalledTimes(4);
    const calledTimes = mockTrigger.mock.calls.map((call) => call[0] as number);
    expect(calledTimes).toEqual([0, 4, 8, 12].map((step) => step * 0.1));
    for (const call of mockTrigger.mock.calls) {
      expect(call[1]).toBe(0.8);
    }
  });

  it('wraps stepIndex past pattern length (bar loops)', () => {
    const kick = makeTrack({ id: 'kick' });
    const kickInstrument = makeMockInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => kickInstrument });

    scheduler.setTracks([kick]);
    scheduler.setActivePattern(makePattern({ kick: makeSteps(16, [0]) }));

    scheduler.processStep(16, 1.0); // 16 % 16 === 0
    scheduler.processStep(32, 2.0); // 32 % 16 === 0

    expect(kickInstrument.trigger).toHaveBeenCalledTimes(2);
  });

  it('does not trigger inactive steps', () => {
    const kick = makeTrack({ id: 'kick' });
    const kickInstrument = makeMockInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => kickInstrument });

    scheduler.setTracks([kick]);
    scheduler.setActivePattern(makePattern({ kick: makeSteps(16, [0]) }));

    scheduler.processStep(1, 0.1);

    expect(kickInstrument.trigger).not.toHaveBeenCalled();
  });

  it('respects solo: soloing one track silences the others', () => {
    const kick = makeTrack({ id: 'kick', solo: true });
    const snare = makeTrack({ id: 'snare', drumType: 'snare' });
    const kickInstrument = makeMockInstrument();
    const snareInstrument = makeMockInstrument();
    const scheduler = new SequencerScheduler({
      getInstrument: (id) => (id === 'kick' ? kickInstrument : snareInstrument),
    });

    scheduler.setTracks([kick, snare]);
    scheduler.setActivePattern(
      makePattern({ kick: makeSteps(16, [0]), snare: makeSteps(16, [0]) })
    );

    scheduler.processStep(0, 0);

    expect(kickInstrument.trigger).toHaveBeenCalledTimes(1);
    expect(snareInstrument.trigger).not.toHaveBeenCalled();
  });

  it('respects mute', () => {
    const kick = makeTrack({ id: 'kick', mute: true });
    const kickInstrument = makeMockInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => kickInstrument });

    scheduler.setTracks([kick]);
    scheduler.setActivePattern(makePattern({ kick: makeSteps(16, [0]) }));

    scheduler.processStep(0, 0);

    expect(kickInstrument.trigger).not.toHaveBeenCalled();
  });

  it('is a no-op before setActivePattern is called', () => {
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined });
    expect(() => scheduler.processStep(0, 0)).not.toThrow();
  });
});

describe('SequencerScheduler.processStep — piano-roll notes', () => {
  it('triggers a synth note exactly once when the transport crosses its start step (C4 step 0 dur 4 @120bpm)', () => {
    const synth = makeSynthTrack();
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({
      getInstrument: () => undefined,
      getPitchedInstrument: () => instrument,
    });

    scheduler.setTracks([synth]);
    scheduler.setActivePattern(makePattern({}, 16, { [synth.id]: [makeNote({ pitch: 60, startStep: 0, duration: 4, velocity: 0.9 })] }));

    for (let step = 0; step < 16; step += 1) {
      scheduler.processStep(step, step * 0.1);
    }

    expect(instrument.triggerNote).toHaveBeenCalledTimes(1);
    expect(instrument.triggerNote).toHaveBeenCalledWith(expect.closeTo(261.6256, 3), 0.5, 0, 0.9);
  });

  it('does not re-trigger a note on steps other than its startStep', () => {
    const synth = makeSynthTrack();
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined, getPitchedInstrument: () => instrument });

    scheduler.setTracks([synth]);
    scheduler.setActivePattern(makePattern({}, 16, { [synth.id]: [makeNote({ startStep: 4, duration: 2 })] }));

    scheduler.processStep(0, 0);
    scheduler.processStep(5, 0.5);

    expect(instrument.triggerNote).not.toHaveBeenCalled();
  });

  it('cuts a note duration off at the end of the pattern instead of wrapping', () => {
    const synth = makeSynthTrack();
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined, getPitchedInstrument: () => instrument });

    scheduler.setTracks([synth]);
    // pattern length 16, note starts at 14 with duration 8 -> cut to 2 steps = 0.25s @120bpm
    scheduler.setActivePattern(makePattern({}, 16, { [synth.id]: [makeNote({ startStep: 14, duration: 8 })] }));

    scheduler.processStep(14, 1.4);

    expect(instrument.triggerNote).toHaveBeenCalledTimes(1);
    const [, durationSec] = (instrument.triggerNote as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(durationSec).toBeCloseTo(0.25, 6);
  });

  it('respects mute/solo for synth tracks the same as drum tracks', () => {
    const synth = makeSynthTrack({ mute: true });
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined, getPitchedInstrument: () => instrument });

    scheduler.setTracks([synth]);
    scheduler.setActivePattern(makePattern({}, 16, { [synth.id]: [makeNote({ startStep: 0 })] }));

    scheduler.processStep(0, 0);

    expect(instrument.triggerNote).not.toHaveBeenCalled();
  });

  it('one-shot sampler tracks trigger from pattern.steps (drum-style), ignoring pattern.notes', () => {
    const sampler = makeSamplerTrack({ mode: 'one-shot' });
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined, getPitchedInstrument: () => instrument });

    scheduler.setTracks([sampler]);
    scheduler.setActivePattern(makePattern({ [sampler.id]: makeSteps(16, [0, 8]) }, 16));

    scheduler.processStep(0, 0);
    scheduler.processStep(8, 0.8);

    expect(instrument.triggerNote).toHaveBeenCalledTimes(2);
  });

  it('pitched sampler tracks trigger from pattern.notes like a synth track', () => {
    const sampler = makeSamplerTrack({ mode: 'pitched' });
    const instrument = makeMockPitchedInstrument();
    const scheduler = new SequencerScheduler({ getInstrument: () => undefined, getPitchedInstrument: () => instrument });

    scheduler.setTracks([sampler]);
    scheduler.setActivePattern(makePattern({}, 16, { [sampler.id]: [makeNote({ startStep: 0, duration: 4 })] }));

    scheduler.processStep(0, 0);

    expect(instrument.triggerNote).toHaveBeenCalledTimes(1);
  });
});
