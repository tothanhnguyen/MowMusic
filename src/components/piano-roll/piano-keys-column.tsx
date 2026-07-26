/**
 * piano-keys-column.tsx — sticky left column of `note-grid.tsx`: one key
 * per pitch row (C6 at top down to C2), click previews that pitch through
 * `AudioEngine.previewNote`. Never imports 'tone' — goes through the engine
 * facade like every other UI component.
 */

import type { CSSProperties } from 'react';
import { audioEngine } from '../../audio/audio-engine';
import { isBlackKey, midiToName } from '../../audio/note-math';
import { PIANO_ROLL_ROWS, ROW_HEIGHT_PX } from './piano-roll-constants';
import styles from './piano-keys-column.module.css';

export interface PianoKeysColumnProps {
  trackId: string;
  style?: CSSProperties;
}

export function PianoKeysColumn({ trackId, style }: PianoKeysColumnProps) {
  return (
    <div className={styles.column} style={style}>
      {PIANO_ROLL_ROWS.map((midi) => (
        <button
          key={midi}
          type="button"
          className={isBlackKey(midi) ? styles.blackKey : styles.whiteKey}
          style={{ height: ROW_HEIGHT_PX }}
          onClick={() => audioEngine.previewNote(trackId, midi)}
          aria-label={`Preview ${midiToName(midi)}`}
        >
          {midi % 12 === 0 ? midiToName(midi) : ''}
        </button>
      ))}
    </div>
  );
}
