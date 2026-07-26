/**
 * pattern-view.tsx — container for the Pattern tab: pattern switcher on
 * top, step grid (with per-row track headers) below, "+ add track" menu
 * under that.
 */

import { useState } from 'react';
import { PianoRollOverlay } from '../piano-roll/piano-roll-overlay';
import { useProjectStore } from '../../store/project-store';
import { AddTrackMenu } from './add-track-menu';
import { PatternSwitcher } from './pattern-switcher';
import styles from './pattern-view.module.css';
import { StepGrid } from './step-grid';
import { TrackHeader } from './track-header';

export function PatternView() {
  const tracks = useProjectStore((s) => s.project.tracks);
  const currentPatternId = useProjectStore((s) => s.currentPatternId);
  const pattern = useProjectStore(
    (s) => s.project.patterns.find((p) => p.id === s.currentPatternId) ?? s.project.patterns[0]
  );
  const [pianoRollTrackId, setPianoRollTrackId] = useState<string | null>(null);

  return (
    <div className={styles.view}>
      <PatternSwitcher />
      {pattern && (
        <StepGrid
          key={currentPatternId}
          pattern={pattern}
          tracks={tracks}
          renderTrackHeader={(track) => <TrackHeader track={track} />}
          onOpenPianoRoll={setPianoRollTrackId}
        />
      )}
      <AddTrackMenu />

      {pianoRollTrackId && <PianoRollOverlay trackId={pianoRollTrackId} onClose={() => setPianoRollTrackId(null)} />}
    </div>
  );
}
