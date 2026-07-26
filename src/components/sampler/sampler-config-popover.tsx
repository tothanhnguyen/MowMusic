/**
 * sampler-config-popover.tsx — opened from `track-header.tsx` for a sampler
 * track: current sample name, mode toggle (one-shot ↔ pitched), root-note
 * picker (only meaningful in pitched mode), and a drop zone to upload/
 * replace the sample.
 */

import { useEffect, useState } from 'react';
import { midiToName } from '../../audio/note-math';
import { PIANO_ROLL_ROWS } from '../piano-roll/piano-roll-constants';
import { getSample } from '../../persistence/sample-blob-storage';
import { useProjectStore } from '../../store/project-store';
import type { SamplerTrack } from '../../store/project-types';
import { SampleDropZone } from './sample-drop-zone';
import styles from './sampler-config-popover.module.css';

export interface SamplerConfigPopoverProps {
  track: SamplerTrack;
  onClose: () => void;
}

export function SamplerConfigPopover({ track, onClose }: SamplerConfigPopoverProps) {
  const setSamplerConfig = useProjectStore((s) => s.setSamplerConfig);
  const [sampleName, setSampleName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!track.sampleId) {
      setSampleName(null);
      return;
    }
    void getSample(track.sampleId).then((record) => {
      if (!cancelled) setSampleName(record?.name ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [track.sampleId]);

  return (
    <div className={styles.popover} role="dialog" aria-label={`${track.name} sample settings`}>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
        ×
      </button>

      <div className={styles.fileName}>{sampleName ?? 'No sample loaded'}</div>

      <div className={styles.modeToggle} role="group" aria-label="Playback mode">
        <button
          type="button"
          className={track.mode === 'one-shot' ? styles.modeActive : styles.mode}
          onClick={() => setSamplerConfig(track.id, { mode: 'one-shot' })}
        >
          One-shot
        </button>
        <button
          type="button"
          className={track.mode === 'pitched' ? styles.modeActive : styles.mode}
          onClick={() => setSamplerConfig(track.id, { mode: 'pitched' })}
        >
          Pitched
        </button>
      </div>

      {track.mode === 'pitched' && (
        <label className={styles.rootNoteLabel}>
          Root note
          <select
            className={styles.rootNoteSelect}
            value={track.rootNote}
            onChange={(event) => setSamplerConfig(track.id, { mode: 'pitched', rootNote: Number(event.target.value) })}
          >
            {PIANO_ROLL_ROWS.map((midi) => (
              <option key={midi} value={midi}>
                {midiToName(midi)}
              </option>
            ))}
          </select>
        </label>
      )}

      <SampleDropZone trackId={track.id} currentMode={track.mode} currentRootNote={track.rootNote} />
    </div>
  );
}
