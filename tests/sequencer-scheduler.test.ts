import { describe, expect, it, vi } from 'vitest';
import { SequencerScheduler } from '../src/audio/sequencer-scheduler';
import type { DrumInstrument } from '../src/audio/instruments/drum-synth-factory';
import type { DrumTrack, Pattern, StepData } from '../src/store/project-types';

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

function makeSteps(length: number, activeIndexes: number[]): StepData[] {
  return Array.from({ length }, (_, i) => ({ active: activeIndexes.includes(i), velocity: 0.8 }));
}

function makePattern(steps: Record<string, StepData[]>, length = 16): Pattern {
  return { id: 'pattern-1', name: 'Pattern 1', length, steps, notes: {} };
}

function makeMockInstrument(): DrumInstrument {
  return { trigger: vi.fn(), update: vi.fn(), dispose: vi.fn() };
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
