/**
 * synth-params-popover.tsx — 3-knob editor (cutoff/attack/release) for a
 * synth track, opened from `track-header.tsx`. Mirrors
 * `drum-params-popover.tsx`'s layout/conventions.
 *
 * Note: the design spec lists a 4th "volume" knob; that maps to
 * `TrackBase.volume`, which isn't wired into the audio graph yet (no
 * gain-staging exists for ANY track type — mixer channel strips are phase
 * 4's job). Adding it here would be premature (YAGNI) ahead of that
 * plumbing, so this popover only exposes the 3 params the synth engine
 * actually reads (`synth-preset-factory.ts`).
 */

import { useProjectStore, type SynthParamName } from '../../store/project-store';
import type { SynthTrack } from '../../store/project-types';
import { Knob } from '../common/knob';
import styles from './drum-params-popover.module.css';

export interface SynthParamsPopoverProps {
  track: SynthTrack;
  onClose: () => void;
}

const DEFAULT_PARAM = 0.5;
const KNOB_SIZE = 40;

const PARAM_KNOBS: Array<{ name: SynthParamName; label: string }> = [
  { name: 'cutoff', label: 'Cutoff' },
  { name: 'attack', label: 'Attack' },
  { name: 'release', label: 'Release' },
];

export function SynthParamsPopover({ track, onClose }: SynthParamsPopoverProps) {
  const setSynthParam = useProjectStore((s) => s.setSynthParam);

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
            onChange={(value) => setSynthParam(track.id, name, value)}
          />
        ))}
      </div>
    </div>
  );
}
