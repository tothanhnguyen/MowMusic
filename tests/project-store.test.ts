import { beforeEach, describe, expect, it } from 'vitest';
import { BPM_MAX, BPM_MIN, useProjectStore } from '../src/store/project-store';
import { createDefaultProject } from '../src/store/create-default-project';

beforeEach(() => {
  useProjectStore.setState({ project: createDefaultProject() });
});

describe('project store — bpm', () => {
  it('clamps bpm above the max down to 240', () => {
    useProjectStore.getState().setBpm(300);
    expect(useProjectStore.getState().project.bpm).toBe(BPM_MAX);
  });

  it('clamps bpm below the min up to 40', () => {
    useProjectStore.getState().setBpm(10);
    expect(useProjectStore.getState().project.bpm).toBe(BPM_MIN);
  });

  it('accepts bpm within range unchanged', () => {
    useProjectStore.getState().setBpm(140);
    expect(useProjectStore.getState().project.bpm).toBe(140);
  });
});

describe('project store — swing', () => {
  it('clamps swing to [0, 1]', () => {
    useProjectStore.getState().setSwing(1.5);
    expect(useProjectStore.getState().project.swing).toBe(1);

    useProjectStore.getState().setSwing(-0.5);
    expect(useProjectStore.getState().project.swing).toBe(0);
  });
});

describe('project store — transport/session state', () => {
  it('toggles playing', () => {
    useProjectStore.getState().setPlaying(true);
    expect(useProjectStore.getState().playing).toBe(true);
  });

  it('toggles metronome', () => {
    useProjectStore.getState().setMetronome(true);
    expect(useProjectStore.getState().metronomeOn).toBe(true);
  });

  it('sets audioReady', () => {
    useProjectStore.getState().setAudioReady(true);
    expect(useProjectStore.getState().audioReady).toBe(true);
  });
});

describe('default project', () => {
  it('has 4 drum tracks and 1 pattern of 16 steps', () => {
    const project = createDefaultProject();
    expect(project.tracks).toHaveLength(4);
    expect(project.tracks.every((t) => t.kind === 'drum')).toBe(true);
    expect(project.patterns).toHaveLength(1);
    expect(project.patterns[0].length).toBe(16);
    for (const track of project.tracks) {
      expect(project.patterns[0].steps[track.id]).toHaveLength(16);
    }
  });
});
