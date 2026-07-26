/**
 * drum-params-popover.tsx — 3-knob editor (pitch/decay/tone) for a drum
 * track, opened from `track-header.tsx`. The preview button is the one
 * direct `audioEngine` call here (a one-off trigger, not tied to the
 * transport grid) — still never touches 'tone' directly.
 */

import { audioEngine } from '../../audio/audio-engine';
import { useProjectStore, type DrumParamName } from '../../store/project-store';
import type { DrumTrack } from '../../store/project-types';
import { Knob } from '../common/knob';
import styles from './drum-params-popover.module.css';

export interface DrumParamsPopoverProps {
  track: DrumTrack;
  onClose: () => void;
}

const DEFAULT_PARAM = 0.5;
const KNOB_SIZE = 40;

const PARAM_KNOBS: Array<{ name: DrumParamName; label: string }> = [
  { name: 'pitch', label: 'Pitch' },
  { name: 'decay', label: 'Decay' },
  { name: 'tone', label: 'Tone' },
];

export function DrumParamsPopover({ track, onClose }: DrumParamsPopoverProps) {
  const setDrumParam = useProjectStore((s) => s.setDrumParam);

  return (
    <div className={styles.popover} role="dialog" aria-label={`${track.name} parameters`}>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
        ×
      </button>

      <div className={styles.knobs}>
        {PARAM_KNOBS.map(({ name, label }) => (
          <Knob
            key={name}
            value={track.synthParams[name] ?? DEFAULT_PARAM}
            min={0}
            max={1}
            defaultValue={DEFAULT_PARAM}
            size={KNOB_SIZE}
            label={label}
            onChange={(value) => setDrumParam(track.id, name, value)}
          />
        ))}
      </div>

      <button type="button" className={styles.preview} onClick={() => audioEngine.previewDrum(track.id)}>
        {'▶'} Preview
      </button>
    </div>
  );
}
