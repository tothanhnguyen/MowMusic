/**
 * piano-roll-constants.ts — layout constants shared by every piano-roll
 * component (`note-grid`, `note-grid-interactions`, `piano-keys-column`,
 * `note-rect`) so row/column geometry can't drift out of sync between them.
 */

import { PIANO_ROLL_MAX_MIDI, PIANO_ROLL_MIN_MIDI } from '../../store/pattern-mutations';

export { PIANO_ROLL_MAX_MIDI, PIANO_ROLL_MIN_MIDI };

/** Pitch rows, highest first (top of the grid) — C6 down to C2. */
export const PIANO_ROLL_ROWS: number[] = Array.from(
  { length: PIANO_ROLL_MAX_MIDI - PIANO_ROLL_MIN_MIDI + 1 },
  (_, i) => PIANO_ROLL_MAX_MIDI - i
);

/** Height of one pitch row, in px — drives both grid `grid-template-rows` and pointer math. */
export const ROW_HEIGHT_PX = 16;
/** Width of the sticky piano-keys column, in px. */
export const KEYS_COLUMN_WIDTH_PX = 44;
/** Width of one step column, in px — fixed (not `1fr`) so pointer coordinate math is exact. */
export const STEP_COLUMN_WIDTH_PX = 28;

/** 0-based row index (top = 0) for a MIDI pitch. */
export function rowIndexForPitch(pitch: number): number {
  return PIANO_ROLL_MAX_MIDI - pitch;
}

/** MIDI pitch for a 0-based row index (top = 0). */
export function pitchForRowIndex(rowIndex: number): number {
  return PIANO_ROLL_MAX_MIDI - rowIndex;
}
