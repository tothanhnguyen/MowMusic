import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultProject } from '../src/store/create-default-project';
import { useProjectStore } from '../src/store/project-store';
import type { Note } from '../src/store/project-types';

function resetStore(): void {
  const project = createDefaultProject();
  useProjectStore.setState({ project, currentPatternId: project.patterns[0].id });
}

beforeEach(resetStore);

function baseNote(overrides: Partial<Omit<Note, 'id'>> = {}): Omit<Note, 'id'> {
  return { pitch: 60, startStep: 0, duration: 4, velocity: 0.8, ...overrides };
}

describe('addSynthTrack / addSamplerTrack', () => {
  it('addSynthTrack creates a synth track wired into every pattern', () => {
    const id = useProjectStore.getState().addSynthTrack('bass');
    const state = useProjectStore.getState();

    expect(id).not.toBe('');
    const track = state.project.tracks.find((t) => t.id === id);
    expect(track?.kind).toBe('synth');
    expect((track as { preset: string }).preset).toBe('bass');
    expect(state.project.patterns[0].notes[id]).toEqual([]);
    expect(state.project.patterns[0].steps[id]).toHaveLength(16);
  });

  it('addSamplerTrack creates a sampler track defaulting to one-shot mode with no sample', () => {
    const id = useProjectStore.getState().addSamplerTrack();
    const state = useProjectStore.getState();

    const track = state.project.tracks.find((t) => t.id === id);
    expect(track?.kind).toBe('sampler');
    expect((track as { sampleId: string | null }).sampleId).toBeNull();
    expect((track as { mode: string }).mode).toBe('one-shot');
    expect(state.project.patterns[0].notes[id]).toEqual([]);
  });
});

describe('addNote', () => {
  it('adds a note and returns its id', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;

    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote());

    expect(noteId).not.toBe('');
    const notes = useProjectStore.getState().project.patterns[0].notes[trackId];
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ id: noteId, pitch: 60, startStep: 0, duration: 4, velocity: 0.8 });
  });

  it('rejects a note that overlaps an existing note at the same pitch', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 0, duration: 4 }));

    const rejectedId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 2, duration: 4 }));

    expect(rejectedId).toBe('');
    expect(useProjectStore.getState().project.patterns[0].notes[trackId]).toHaveLength(1);
  });

  it('allows an overlapping range at a different pitch', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 0, duration: 4 }));

    const secondId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 62, startStep: 0, duration: 4 }));

    expect(secondId).not.toBe('');
    expect(useProjectStore.getState().project.patterns[0].notes[trackId]).toHaveLength(2);
  });

  it('allows an adjacent (non-overlapping) note at the same pitch', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 0, duration: 4 }));

    const secondId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 4, duration: 4 }));

    expect(secondId).not.toBe('');
  });

  it('clamps duration so the note never extends past the pattern length', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;

    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 14, duration: 8 }));

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.duration).toBe(2); // 16 - 14
  });

  it('clamps pitch into the piano-roll range (C2..C6)', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;

    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 200 }));

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.pitch).toBe(84);
  });
});

describe('moveNote', () => {
  it('moves pitch and step by the given delta', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 4, duration: 2 }));

    useProjectStore.getState().moveNote(patternId, trackId, noteId, 2, 3);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.pitch).toBe(62);
    expect(note?.startStep).toBe(7);
  });

  it('clamps startStep to never go negative', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 1, duration: 2 }));

    useProjectStore.getState().moveNote(patternId, trackId, noteId, 0, -10);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.startStep).toBe(0);
  });

  it('clamps startStep so the note stays inside the pattern', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 10, duration: 4 }));

    useProjectStore.getState().moveNote(patternId, trackId, noteId, 0, 10);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.startStep).toBe(12); // 16 - duration(4)
  });

  it('clamps pitch to the piano-roll range', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 84 }));

    useProjectStore.getState().moveNote(patternId, trackId, noteId, 20, 0);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.pitch).toBe(84);
  });

  it('does not mutate sibling notes', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteAId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 0, duration: 2 }));
    useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 65, startStep: 8, duration: 2 }));
    const before = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id !== noteAId);

    useProjectStore.getState().moveNote(patternId, trackId, noteAId, 1, 1);

    const after = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id !== noteAId);
    expect(after).toBe(before);
  });
});

describe('resizeNote', () => {
  it('clamps duration to a minimum of 1 step', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 0, duration: 4 }));

    useProjectStore.getState().resizeNote(patternId, trackId, noteId, -3);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.duration).toBe(1);
  });

  it('clamps duration so the note never extends past the pattern length', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ startStep: 12, duration: 2 }));

    useProjectStore.getState().resizeNote(patternId, trackId, noteId, 20);

    const note = useProjectStore.getState().project.patterns[0].notes[trackId].find((n) => n.id === noteId);
    expect(note?.duration).toBe(4); // 16 - 12
  });
});

describe('deleteNote', () => {
  it('removes the note by id and leaves others intact', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteAId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 60, startStep: 0, duration: 2 }));
    const noteBId = useProjectStore.getState().addNote(patternId, trackId, baseNote({ pitch: 65, startStep: 0, duration: 2 }));

    useProjectStore.getState().deleteNote(patternId, trackId, noteAId);

    const notes = useProjectStore.getState().project.patterns[0].notes[trackId];
    expect(notes).toHaveLength(1);
    expect(notes[0].id).toBe(noteBId);
  });
});

describe('setNoteVelocity', () => {
  it('clamps velocity to [0, 1]', () => {
    const trackId = useProjectStore.getState().addSynthTrack('lead');
    const patternId = useProjectStore.getState().currentPatternId;
    const noteId = useProjectStore.getState().addNote(patternId, trackId, baseNote());

    useProjectStore.getState().setNoteVelocity(patternId, trackId, noteId, 1.5);
    expect(useProjectStore.getState().project.patterns[0].notes[trackId][0].velocity).toBe(1);

    useProjectStore.getState().setNoteVelocity(patternId, trackId, noteId, -0.5);
    expect(useProjectStore.getState().project.patterns[0].notes[trackId][0].velocity).toBe(0);
  });
});

describe('setSynthParam', () => {
  it('clamps the value and only applies to synth tracks', () => {
    const trackId = useProjectStore.getState().addSynthTrack('pad');

    useProjectStore.getState().setSynthParam(trackId, 'cutoff', 1.4);

    const track = useProjectStore.getState().project.tracks.find((t) => t.id === trackId);
    expect((track as { synthParams: Record<string, number> }).synthParams.cutoff).toBe(1);
  });

  it('is a no-op on a non-synth track', () => {
    const drumTrackId = useProjectStore.getState().project.tracks[0].id;

    useProjectStore.getState().setSynthParam(drumTrackId, 'cutoff', 0.9);

    const track = useProjectStore.getState().project.tracks.find((t) => t.id === drumTrackId);
    expect((track as { synthParams: Record<string, number> }).synthParams.cutoff).toBeUndefined();
  });
});

describe('setSamplerConfig', () => {
  it('sets sampleId, mode and rootNote', () => {
    const trackId = useProjectStore.getState().addSamplerTrack();

    useProjectStore.getState().setSamplerConfig(trackId, { sampleId: 'sample-1', mode: 'pitched', rootNote: 67 });

    const track = useProjectStore.getState().project.tracks.find((t) => t.id === trackId);
    expect(track).toMatchObject({ sampleId: 'sample-1', mode: 'pitched', rootNote: 67 });
  });

  it('keeps the existing sampleId when omitted from the update', () => {
    const trackId = useProjectStore.getState().addSamplerTrack();
    useProjectStore.getState().setSamplerConfig(trackId, { sampleId: 'sample-1', mode: 'one-shot' });

    useProjectStore.getState().setSamplerConfig(trackId, { mode: 'pitched' });

    const track = useProjectStore.getState().project.tracks.find((t) => t.id === trackId);
    expect(track).toMatchObject({ sampleId: 'sample-1', mode: 'pitched' });
  });

  it('is a no-op on a non-sampler track', () => {
    const drumTrackId = useProjectStore.getState().project.tracks[0].id;

    useProjectStore.getState().setSamplerConfig(drumTrackId, { sampleId: 'x', mode: 'one-shot' });

    const track = useProjectStore.getState().project.tracks.find((t) => t.id === drumTrackId);
    expect(track?.kind).toBe('drum');
  });
});
