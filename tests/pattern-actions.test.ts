import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../src/store/create-default-project';
import { getAudibleTrackIds, MAX_DRUM_TRACKS, useProjectStore } from '../src/store/project-store';

function resetStore(): void {
  const project = createDefaultProject();
  useProjectStore.setState({ project, currentPatternId: project.patterns[0].id });
}

beforeEach(resetStore);

describe('step actions', () => {
  it('toggleStep flips only the targeted index', () => {
    const { project, toggleStep } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;

    toggleStep(patternId, trackId, 3);

    const steps = useProjectStore.getState().project.patterns[0].steps[trackId];
    expect(steps[3].active).toBe(true);
    expect(steps.filter((s) => s.active)).toHaveLength(1);

    toggleStep(patternId, trackId, 3);
    expect(useProjectStore.getState().project.patterns[0].steps[trackId][3].active).toBe(false);
  });

  it('does not re-create sibling step objects (memoization safety)', () => {
    const { project, toggleStep } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;
    const before = project.patterns[0].steps[trackId][7];

    toggleStep(patternId, trackId, 3);

    const after = useProjectStore.getState().project.patterns[0].steps[trackId][7];
    expect(after).toBe(before);
  });

  it('setStepVelocity clamps to [0, 1] and auto-activates the step', () => {
    const { project, setStepVelocity } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;

    setStepVelocity(patternId, trackId, 0, 1.5);
    let step = useProjectStore.getState().project.patterns[0].steps[trackId][0];
    expect(step.velocity).toBe(1);
    expect(step.active).toBe(true);

    setStepVelocity(patternId, trackId, 0, -0.5);
    step = useProjectStore.getState().project.patterns[0].steps[trackId][0];
    expect(step.velocity).toBe(0);
    expect(step.active).toBe(true);
  });
});

describe('pattern management', () => {
  it('addPattern creates a new 16-step pattern and switches to it', () => {
    const before = useProjectStore.getState().project.patterns.length;
    const newId = useProjectStore.getState().addPattern();

    const state = useProjectStore.getState();
    expect(state.project.patterns).toHaveLength(before + 1);
    expect(state.currentPatternId).toBe(newId);
    expect(state.project.patterns.at(-1)?.length).toBe(16);
  });

  it('duplicatePattern clones steps without sharing references', () => {
    const { project, toggleStep, duplicatePattern } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;
    toggleStep(patternId, trackId, 2);

    const newId = duplicatePattern(patternId);
    const state = useProjectStore.getState();
    const cloned = state.project.patterns.find((p) => p.id === newId);

    expect(cloned).toBeDefined();
    expect(cloned!.steps[trackId][2].active).toBe(true);
    expect(cloned!.steps[trackId]).not.toBe(state.project.patterns[0].steps[trackId]);
  });

  it('renamePattern truncates to 40 chars', () => {
    const { project, renamePattern } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const longName = 'x'.repeat(60);

    renamePattern(patternId, longName);

    expect(useProjectStore.getState().project.patterns[0].name).toHaveLength(40);
  });

  it('setPatternLength 16→32 keeps the first 16 steps and pads the rest empty', () => {
    const { project, toggleStep, setPatternLength } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;
    toggleStep(patternId, trackId, 0);
    toggleStep(patternId, trackId, 4);

    setPatternLength(patternId, 32);

    const steps = useProjectStore.getState().project.patterns[0].steps[trackId];
    expect(steps).toHaveLength(32);
    expect(steps[0].active).toBe(true);
    expect(steps[4].active).toBe(true);
    expect(steps.slice(16).every((s) => !s.active)).toBe(true);
  });

  it('setPatternLength 32→16 truncates to the first 16 steps', () => {
    const { project, setPatternLength, toggleStep } = useProjectStore.getState();
    const patternId = project.patterns[0].id;
    const trackId = project.tracks[0].id;
    setPatternLength(patternId, 32);
    toggleStep(patternId, trackId, 20);

    setPatternLength(patternId, 16);

    const steps = useProjectStore.getState().project.patterns[0].steps[trackId];
    expect(steps).toHaveLength(16);
  });

  it('deletePattern blocks deleting the last remaining pattern', () => {
    const patternId = useProjectStore.getState().project.patterns[0].id;
    useProjectStore.getState().deletePattern(patternId);

    expect(useProjectStore.getState().project.patterns).toHaveLength(1);
    expect(useProjectStore.getState().project.patterns[0].id).toBe(patternId);
  });

  it('deletePattern removes a pattern when more than one exists', () => {
    const secondId = useProjectStore.getState().addPattern();
    const firstId = useProjectStore.getState().project.patterns[0].id;

    useProjectStore.getState().deletePattern(secondId);

    const state = useProjectStore.getState();
    expect(state.project.patterns).toHaveLength(1);
    expect(state.project.patterns[0].id).toBe(firstId);
    expect(state.currentPatternId).toBe(firstId);
  });
});

describe('track management', () => {
  it('addDrumTrack adds a track and wires empty steps into every pattern', () => {
    const id = useProjectStore.getState().addDrumTrack('tom808');
    const state = useProjectStore.getState();

    expect(id).not.toBe('');
    expect(state.project.tracks.find((t) => t.id === id)?.drumType).toBe('tom808');
    expect(state.project.patterns[0].steps[id]).toHaveLength(16);
  });

  it('addDrumTrack refuses past the 8-track cap', () => {
    for (let i = 0; i < MAX_DRUM_TRACKS - 4; i += 1) {
      useProjectStore.getState().addDrumTrack('kick');
    }
    expect(useProjectStore.getState().project.tracks).toHaveLength(MAX_DRUM_TRACKS);

    const result = useProjectStore.getState().addDrumTrack('snare');

    expect(result).toBe('');
    expect(useProjectStore.getState().project.tracks).toHaveLength(MAX_DRUM_TRACKS);
  });

  it('removeTrack drops the track and its per-pattern step/note data', () => {
    const trackId = useProjectStore.getState().project.tracks[0].id;
    useProjectStore.getState().removeTrack(trackId);

    const state = useProjectStore.getState();
    expect(state.project.tracks.find((t) => t.id === trackId)).toBeUndefined();
    expect(state.project.patterns[0].steps[trackId]).toBeUndefined();
  });

  it('setDrumParam clamps and only applies to drum tracks', () => {
    const trackId = useProjectStore.getState().project.tracks[0].id;
    useProjectStore.getState().setDrumParam(trackId, 'pitch', 1.4);

    const track = useProjectStore.getState().project.tracks[0];
    expect(track.kind).toBe('drum');
    expect((track as { synthParams: Record<string, number> }).synthParams.pitch).toBe(1);
  });

  it('toggleMute and toggleSolo flip their respective flags', () => {
    const trackId = useProjectStore.getState().project.tracks[0].id;
    useProjectStore.getState().toggleMute(trackId);
    expect(useProjectStore.getState().project.tracks[0].mute).toBe(true);

    useProjectStore.getState().toggleSolo(trackId);
    expect(useProjectStore.getState().project.tracks[0].solo).toBe(true);
  });
});

describe('getAudibleTrackIds', () => {
  it('with no solo, audible = all non-muted tracks', () => {
    const { project, toggleMute } = useProjectStore.getState();
    const [a, b] = project.tracks;
    toggleMute(a.id);

    const audible = getAudibleTrackIds(useProjectStore.getState().project.tracks);
    expect(audible.has(a.id)).toBe(false);
    expect(audible.has(b.id)).toBe(true);
  });

  it('soloing track A treats B and C as muted, regardless of their own mute flag', () => {
    const { project, toggleSolo } = useProjectStore.getState();
    const [a, b, c] = project.tracks;
    toggleSolo(a.id);

    const audible = getAudibleTrackIds(useProjectStore.getState().project.tracks);
    expect(audible.has(a.id)).toBe(true);
    expect(audible.has(b.id)).toBe(false);
    expect(audible.has(c.id)).toBe(false);
  });
});
