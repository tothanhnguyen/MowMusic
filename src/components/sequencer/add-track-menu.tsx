/**
 * add-track-menu.tsx — "+ Add track" trigger under the step grid: pick a
 * `DrumType` (disabled once `MAX_DRUM_TRACKS` is hit), a synth preset, or a
 * sampler track. Flat sectioned menu rather than nested flyouts — simplest
 * shape that covers all three track kinds (KISS).
 */

import { useState } from 'react';
import { MAX_DRUM_TRACKS, useProjectStore } from '../../store/project-store';
import type { DrumType, SynthPresetId } from '../../store/project-types';
import styles from './add-track-menu.module.css';

const DRUM_TYPE_OPTIONS: Array<{ value: DrumType; label: string }> = [
  { value: 'kick', label: 'Kick' },
  { value: 'snare', label: 'Snare' },
  { value: 'hihat-closed', label: 'Hi-Hat' },
  { value: 'hihat-open', label: 'Open Hat' },
  { value: 'clap', label: 'Clap' },
  { value: 'tom808', label: '808' },
];

const SYNTH_PRESET_OPTIONS: Array<{ value: SynthPresetId; label: string }> = [
  { value: 'bass', label: 'Bass' },
  { value: 'lead', label: 'Lead' },
  { value: 'pad', label: 'Pad' },
  { value: 'keys', label: 'Keys' },
];

export function AddTrackMenu() {
  const drumTrackCount = useProjectStore((s) => s.project.tracks.filter((t) => t.kind === 'drum').length);
  const addDrumTrack = useProjectStore((s) => s.addDrumTrack);
  const addSynthTrack = useProjectStore((s) => s.addSynthTrack);
  const addSamplerTrack = useProjectStore((s) => s.addSamplerTrack);
  const [open, setOpen] = useState(false);

  const atDrumCap = drumTrackCount >= MAX_DRUM_TRACKS;

  return (
    <div className={styles.wrapper}>
      <button type="button" className={styles.trigger} onClick={() => setOpen((prev) => !prev)}>
        + Add track
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          <div className={styles.sectionLabel}>{atDrumCap ? `Drum (max ${MAX_DRUM_TRACKS})` : 'Drum'}</div>
          {DRUM_TYPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              disabled={atDrumCap}
              onClick={() => {
                addDrumTrack(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}

          <div className={styles.sectionLabel}>Synth</div>
          {SYNTH_PRESET_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                addSynthTrack(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}

          <div className={styles.sectionLabel}>Sampler</div>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              addSamplerTrack();
              setOpen(false);
            }}
          >
            Sampler track
          </button>
        </div>
      )}
    </div>
  );
}
