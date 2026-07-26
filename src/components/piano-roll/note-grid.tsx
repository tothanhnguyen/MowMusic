/**
 * note-grid.tsx — piano-roll note editor: pitch rows (C2–C6) × pattern
 * steps. Rendering only — the pointer state machine (create/move/resize/
 * velocity/delete) lives in `note-grid-interactions.ts`.
 *
 * `notes` is the one Zustand subscription here (stable reference unless
 * this track's notes actually change — store actions preserve sibling note
 * references, see `project-store.ts`); each `NoteRect` then re-subscribes
 * to its own note by id so editing one note never re-renders its siblings.
 */

import { useMemo, useRef } from 'react';
import { isBlackKey } from '../../audio/note-math';
import { useProjectStore } from '../../store/project-store';
import type { Pattern, SamplerTrack, SynthTrack } from '../../store/project-types';
import { PlayheadIndicator } from '../sequencer/playhead-indicator';
import styles from './note-grid.module.css';
import { useNoteGridInteractions } from './note-grid-interactions';
import { NoteRect } from './note-rect';
import { PianoKeysColumn } from './piano-keys-column';
import { KEYS_COLUMN_WIDTH_PX, PIANO_ROLL_ROWS, ROW_HEIGHT_PX, STEP_COLUMN_WIDTH_PX } from './piano-roll-constants';

export interface NoteGridProps {
  pattern: Pattern;
  track: SynthTrack | SamplerTrack;
}

export function NoteGrid({ pattern, track }: NoteGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const notes = useProjectStore((s) => s.project.patterns.find((p) => p.id === pattern.id)?.notes[track.id] ?? []);

  const { handleGridPointerDown, handleNotePointerDown, handlePointerMove, handlePointerUp, handleDeleteNote } =
    useNoteGridInteractions({ patternId: pattern.id, trackId: track.id, pattern, containerRef });

  const gridStyle = useMemo(
    () => ({
      gridTemplateColumns: `${KEYS_COLUMN_WIDTH_PX}px repeat(${pattern.length}, ${STEP_COLUMN_WIDTH_PX}px)`,
      gridTemplateRows: `repeat(${PIANO_ROLL_ROWS.length}, ${ROW_HEIGHT_PX}px)`,
    }),
    [pattern.length]
  );

  return (
    <div className={styles.scrollArea}>
      <div
        ref={containerRef}
        className={styles.grid}
        style={gridStyle}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <PianoKeysColumn trackId={track.id} style={{ gridColumn: 1, gridRow: `1 / span ${PIANO_ROLL_ROWS.length}` }} />

        {PIANO_ROLL_ROWS.map((midi, rowIndex) => (
          <div
            key={midi}
            className={isBlackKey(midi) ? styles.blackRow : styles.whiteRow}
            style={{ gridRow: rowIndex + 1, gridColumn: '2 / -1' }}
            aria-hidden="true"
          />
        ))}

        <div
          className={styles.createLayer}
          style={{ gridColumn: '2 / -1', gridRow: '1 / -1' }}
          onPointerDown={handleGridPointerDown}
        />

        {notes.map((note) => (
          <NoteRect
            key={note.id}
            patternId={pattern.id}
            trackId={track.id}
            noteId={note.id}
            color={track.color}
            onPointerDown={(event) => handleNotePointerDown(event, note)}
            onContextMenuDelete={handleDeleteNote}
          />
        ))}

        <PlayheadIndicator length={pattern.length} startColumn={2} />
      </div>
    </div>
  );
}
