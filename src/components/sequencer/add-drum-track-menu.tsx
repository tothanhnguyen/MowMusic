/**
 * add-drum-track-menu.tsx — "+ Add track" trigger under the step grid,
 * opening a small menu to pick a `DrumType`. Disabled once the project
 * hits `MAX_DRUM_TRACKS` (8).
 */

import { useState } from 'react';
import { MAX_DRUM_TRACKS, useProjectStore } from '../../store/project-store';
import type { DrumType } from '../../store/project-types';
import styles from './add-drum-track-menu.module.css';

const DRUM_TYPE_OPTIONS: Array<{ value: DrumType; label: string }> = [
  { value: 'kick', label: 'Kick' },
  { value: 'snare', label: 'Snare' },
  { value: 'hihat-closed', label: 'Hi-Hat' },
  { value: 'hihat-open', label: 'Open Hat' },
  { value: 'clap', label: 'Clap' },
  { value: 'tom808', label: '808' },
];

export function AddDrumTrackMenu() {
  const drumTrackCount = useProjectStore((s) => s.project.tracks.filter((t) => t.kind === 'drum').length);
  const addDrumTrack = useProjectStore((s) => s.addDrumTrack);
  const [open, setOpen] = useState(false);

  const atCap = drumTrackCount >= MAX_DRUM_TRACKS;

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        className={styles.trigger}
        disabled={atCap}
        onClick={() => setOpen((prev) => !prev)}
      >
        {atCap ? `Max ${MAX_DRUM_TRACKS} tracks` : '+ Add track'}
      </button>

      {open && !atCap && (
        <div className={styles.menu} role="menu">
          {DRUM_TYPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                addDrumTrack(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
