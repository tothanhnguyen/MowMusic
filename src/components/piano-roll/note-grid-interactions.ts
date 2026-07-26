/**
 * note-grid-interactions.ts — pointer state machine for `note-grid.tsx`.
 * Extracted so `note-grid.tsx` stays under ~200 lines and this logic is
 * independently readable: create (drag on empty space), move (drag a
 * note), resize (drag its right edge), velocity (Alt+drag vertically),
 * delete (right-click). Grid snap is implicit — steps/rows are the atomic
 * unit, there is no sub-step positioning.
 */

import { useCallback, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { clamp, clamp01 } from '../../store/pattern-mutations';
import { useProjectStore } from '../../store/project-store';
import type { Note, Pattern } from '../../store/project-types';
import { KEYS_COLUMN_WIDTH_PX, pitchForRowIndex, ROW_HEIGHT_PX, STEP_COLUMN_WIDTH_PX } from './piano-roll-constants';

const DEFAULT_NOTE_VELOCITY = 0.8;
/** 100px of vertical drag sweeps the full 0–1 velocity range (matches `step-pad.tsx`). */
const VELOCITY_DRAG_RANGE_PX = 100;
/** Pointer-down within this many px of a note's right edge starts a resize instead of a move. */
const RESIZE_HANDLE_PX = 6;

type DragState =
  | { kind: 'create'; anchorStep: number; pitch: number }
  | { kind: 'move'; noteId: string; startClientX: number; startClientY: number; appliedDStep: number; appliedDPitch: number }
  | { kind: 'resize'; noteId: string; startClientX: number; originalDuration: number }
  | { kind: 'velocity'; noteId: string; startClientY: number; originalVelocity: number };

export interface UseNoteGridInteractionsArgs {
  patternId: string;
  trackId: string;
  pattern: Pattern;
  containerRef: RefObject<HTMLDivElement | null>;
}

export function useNoteGridInteractions({ patternId, trackId, pattern, containerRef }: UseNoteGridInteractionsArgs) {
  const addNote = useProjectStore((s) => s.addNote);
  const moveNote = useProjectStore((s) => s.moveNote);
  const resizeNote = useProjectStore((s) => s.resizeNote);
  const setNoteVelocity = useProjectStore((s) => s.setNoteVelocity);
  const deleteNote = useProjectStore((s) => s.deleteNote);

  const dragRef = useRef<DragState | null>(null);

  const clientXToStep = useCallback(
    (clientX: number) => {
      const left = containerRef.current?.getBoundingClientRect().left ?? 0;
      // The grid's own left edge is column 1 (the sticky piano-keys column) — step columns start after it.
      return Math.floor((clientX - left - KEYS_COLUMN_WIDTH_PX) / STEP_COLUMN_WIDTH_PX);
    },
    [containerRef]
  );

  const clientYToRow = useCallback(
    (clientY: number) => {
      const top = containerRef.current?.getBoundingClientRect().top ?? 0;
      return Math.floor((clientY - top) / ROW_HEIGHT_PX);
    },
    [containerRef]
  );

  /** Pointer-down on empty grid space: starts drawing a new note. */
  const handleGridPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      const step = clientXToStep(event.clientX);
      const row = clientYToRow(event.clientY);
      if (step < 0 || step >= pattern.length) return;

      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind: 'create', anchorStep: step, pitch: pitchForRowIndex(row) };
    },
    [clientXToStep, clientYToRow, pattern.length]
  );

  /** Pointer-down on an existing note: move, resize (right edge), or velocity (Alt+drag). */
  const handleNotePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>, note: Note) => {
    if (event.button === 2) return; // right-click deletes via onContextMenu, not a drag
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    const rect = event.currentTarget.getBoundingClientRect();
    const nearRightEdge = rect.right - event.clientX <= RESIZE_HANDLE_PX;

    if (event.altKey) {
      dragRef.current = { kind: 'velocity', noteId: note.id, startClientY: event.clientY, originalVelocity: note.velocity };
    } else if (nearRightEdge) {
      dragRef.current = { kind: 'resize', noteId: note.id, startClientX: event.clientX, originalDuration: note.duration };
    } else {
      dragRef.current = {
        kind: 'move',
        noteId: note.id,
        startClientX: event.clientX,
        startClientY: event.clientY,
        appliedDStep: 0,
        appliedDPitch: 0,
      };
    }
  }, []);

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.kind === 'move') {
        const totalDStep = Math.round((event.clientX - drag.startClientX) / STEP_COLUMN_WIDTH_PX);
        const totalDPitch = Math.round((drag.startClientY - event.clientY) / ROW_HEIGHT_PX);
        const incDStep = totalDStep - drag.appliedDStep;
        const incDPitch = totalDPitch - drag.appliedDPitch;
        if (incDStep !== 0 || incDPitch !== 0) {
          moveNote(patternId, trackId, drag.noteId, incDPitch, incDStep);
          drag.appliedDStep = totalDStep;
          drag.appliedDPitch = totalDPitch;
        }
      } else if (drag.kind === 'resize') {
        const deltaSteps = Math.round((event.clientX - drag.startClientX) / STEP_COLUMN_WIDTH_PX);
        resizeNote(patternId, trackId, drag.noteId, drag.originalDuration + deltaSteps);
      } else if (drag.kind === 'velocity') {
        const deltaPx = drag.startClientY - event.clientY;
        setNoteVelocity(patternId, trackId, drag.noteId, clamp01(drag.originalVelocity + deltaPx / VELOCITY_DRAG_RANGE_PX));
      }
      // 'create' needs no live feedback — committed once on pointer-up (KISS).
    },
    [moveNote, patternId, resizeNote, setNoteVelocity, trackId]
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag || drag.kind !== 'create') return;

      const currentStep = clamp(clientXToStep(event.clientX), 0, pattern.length - 1);
      const startStep = Math.min(drag.anchorStep, currentStep);
      const duration = Math.abs(currentStep - drag.anchorStep) + 1;
      addNote(patternId, trackId, { pitch: drag.pitch, startStep, duration, velocity: DEFAULT_NOTE_VELOCITY });
    },
    [addNote, clientXToStep, pattern.length, patternId, trackId]
  );

  const handleDeleteNote = useCallback((noteId: string) => deleteNote(patternId, trackId, noteId), [deleteNote, patternId, trackId]);

  return {
    handleGridPointerDown,
    handleNotePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleDeleteNote,
  };
}
