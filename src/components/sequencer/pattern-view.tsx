/**
 * pattern-view.tsx — container for the Pattern tab: pattern switcher on
 * top, step grid (with per-row track headers) below, "+ add track" menu
 * under that.
 */

import { useProjectStore } from '../../store/project-store';
import { AddDrumTrackMenu } from './add-drum-track-menu';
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

  return (
    <div className={styles.view}>
      <PatternSwitcher />
      {pattern && (
        <StepGrid
          key={currentPatternId}
          pattern={pattern}
          tracks={tracks}
          renderTrackHeader={(track) => <TrackHeader track={track} />}
        />
      )}
      <AddDrumTrackMenu />
    </div>
  );
}
