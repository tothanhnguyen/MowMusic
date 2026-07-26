/**
 * piano-roll-overlay.tsx — absolute overlay covering the Pattern tab's main
 * area (not the transport bar or mixer drawer — see `pattern-view.module.css`).
 * Opened by clicking a synth or pitched-sampler track's row in `step-grid.tsx`.
 */

import { useEffect } from 'react';
import { synthPresetLabel } from '../../store/pattern-mutations';
import { useProjectStore } from '../../store/project-store';
import { NoteGrid } from './note-grid';
import styles from './piano-roll-overlay.module.css';

export interface PianoRollOverlayProps {
  trackId: string;
  onClose: () => void;
}

export function PianoRollOverlay({ trackId, onClose }: PianoRollOverlayProps) {
  const track = useProjectStore((s) => s.project.tracks.find((t) => t.id === trackId));
  const pattern = useProjectStore((s) => s.project.patterns.find((p) => p.id === s.currentPatternId));

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!track || (track.kind !== 'synth' && track.kind !== 'sampler') || !pattern) return null;

  const subtitle = track.kind === 'synth' ? synthPresetLabel(track.preset) : `Sampler · ${track.mode}`;

  return (
    <div className={styles.overlay} role="dialog" aria-label={`${track.name} piano roll`}>
      <div className={styles.header}>
        <span className={styles.swatch} style={{ background: track.color }} aria-hidden="true" />
        <span className={styles.title}>{track.name}</span>
        <span className={styles.subtitle}>{subtitle}</span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close piano roll">
          × Close (Esc)
        </button>
      </div>

      <NoteGrid pattern={pattern} track={track} />
    </div>
  );
}
