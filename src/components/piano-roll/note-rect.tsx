/**
 * note-rect.tsx — a single piano-roll note. `memo`-wrapped and subscribed to
 * exactly the one `Note` it renders via a Zustand selector (mirrors
 * `step-pad.tsx`'s per-cell subscription so editing one note never
 * re-renders the rest of the grid — store actions preserve sibling note
 * object references, see `project-store.ts`).
 *
 * Pointer handling itself lives in `note-grid-interactions.ts`; this
 * component only forwards the raw events it receives as props.
 */

import { memo } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useProjectStore } from '../../store/project-store';
import { rowIndexForPitch } from './piano-roll-constants';
import styles from './note-rect.module.css';

export interface NoteRectProps {
  patternId: string;
  trackId: string;
  noteId: string;
  color: string;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>, noteId: string) => void;
  onContextMenuDelete: (noteId: string) => void;
}

export const NoteRect = memo(function NoteRect({
  patternId,
  trackId,
  noteId,
  color,
  onPointerDown,
  onContextMenuDelete,
}: NoteRectProps) {
  const note = useProjectStore((s) =>
    s.project.patterns.find((p) => p.id === patternId)?.notes[trackId]?.find((n) => n.id === noteId)
  );

  if (!note) return null;

  const rowIndex = rowIndexForPitch(note.pitch);

  return (
    <div
      className={styles.note}
      style={{
        gridRow: rowIndex + 1,
        gridColumn: `${note.startStep + 1} / span ${note.duration}`,
        background: color,
        opacity: 0.5 + note.velocity * 0.5,
      }}
      onPointerDown={(event) => onPointerDown(event, noteId)}
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenuDelete(noteId);
      }}
      role="button"
      tabIndex={0}
      aria-label={`Note, velocity ${Math.round(note.velocity * 100)}%`}
    >
      <div className={styles.resizeHandle} data-resize-handle="true" />
    </div>
  );
});
