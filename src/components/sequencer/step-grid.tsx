/**
 * step-grid.tsx — CSS grid: 1 header column + `pattern.length` step
 * columns, 1 row per track. No column gap (kept exact for
 * `playhead-indicator.tsx`'s percentage math); beat-group spacing comes
 * from `step-pad`'s own `groupEnd` margin, not a grid gap.
 */

import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Pattern, Track } from '../../store/project-types';
import { PlayheadIndicator } from './playhead-indicator';
import { StepPad } from './step-pad';
import styles from './step-grid.module.css';

export interface StepGridProps {
  pattern: Pattern;
  tracks: Track[];
  /** Rendered in the header column of each row — the full track-header UI (name, mute/solo, params popover). */
  renderTrackHeader: (track: Track) => ReactNode;
  /** Called when a synth or pitched-sampler track's row is clicked — opens the piano roll for it. */
  onOpenPianoRoll: (trackId: string) => void;
}

const HEADER_COLUMN_WIDTH = '160px';
const STEPS_PER_BEAT = 4;

/** True if a track's row is edited via the piano roll instead of step pads (synth, or a pitched sampler). */
function usesPianoRoll(track: Track): boolean {
  return track.kind === 'synth' || (track.kind === 'sampler' && track.mode === 'pitched');
}

export function StepGrid({ pattern, tracks, renderTrackHeader, onOpenPianoRoll }: StepGridProps) {
  const gridStyle: CSSProperties = {
    gridTemplateColumns: `${HEADER_COLUMN_WIDTH} repeat(${pattern.length}, 1fr)`,
  };

  return (
    <div className={styles.grid} style={gridStyle}>
      {tracks.map((track) => (
        <Fragment key={track.id}>
          <div className={styles.trackHeaderCell}>{renderTrackHeader(track)}</div>
          {usesPianoRoll(track) ? (
            <button
              type="button"
              className={styles.pianoRollTrigger}
              style={{ gridColumn: `2 / span ${pattern.length}` }}
              onClick={() => onOpenPianoRoll(track.id)}
            >
              Open piano roll
            </button>
          ) : (
            Array.from({ length: pattern.length }, (_, stepIndex) => (
              <StepPad
                key={stepIndex}
                patternId={pattern.id}
                trackId={track.id}
                stepIndex={stepIndex}
                color={track.color}
                groupEnd={stepIndex % STEPS_PER_BEAT === STEPS_PER_BEAT - 1 && stepIndex !== pattern.length - 1}
              />
            ))
          )}
        </Fragment>
      ))}
      <PlayheadIndicator length={pattern.length} />
    </div>
  );
}
