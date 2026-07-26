/**
 * track-header.tsx — one row's header cell: color swatch, name (click
 * opens the drum params popover), mute/solo, remove. UI only — reads
 * the store and forwards to `AudioEngine` only via `previewDrum`
 * (through the popover), never imports 'tone'.
 */

import { useState } from 'react';
import { SamplerConfigPopover } from '../sampler/sampler-config-popover';
import { useProjectStore } from '../../store/project-store';
import type { Track } from '../../store/project-types';
import { DrumParamsPopover } from './drum-params-popover';
import { SynthParamsPopover } from './synth-params-popover';
import styles from './track-header.module.css';

export interface TrackHeaderProps {
  track: Track;
}

export function TrackHeader({ track }: TrackHeaderProps) {
  const toggleMute = useProjectStore((s) => s.toggleMute);
  const toggleSolo = useProjectStore((s) => s.toggleSolo);
  const removeTrack = useProjectStore((s) => s.removeTrack);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const canOpenParams = track.kind === 'drum' || track.kind === 'synth' || track.kind === 'sampler';

  return (
    <div className={styles.header}>
      <span className={styles.swatch} style={{ background: track.color }} aria-hidden="true" />

      <button
        type="button"
        className={styles.name}
        disabled={!canOpenParams}
        onClick={() => setPopoverOpen((open) => !open)}
      >
        {track.name}
      </button>

      <div className={styles.controls}>
        <button
          type="button"
          className={`${styles.badge} ${track.mute ? styles.badgeActive : ''}`}
          onClick={() => toggleMute(track.id)}
          aria-pressed={track.mute}
          aria-label={`Mute ${track.name}`}
        >
          M
        </button>
        <button
          type="button"
          className={`${styles.badge} ${track.solo ? styles.badgeActive : ''}`}
          onClick={() => toggleSolo(track.id)}
          aria-pressed={track.solo}
          aria-label={`Solo ${track.name}`}
        >
          S
        </button>
        <button type="button" className={styles.remove} onClick={() => removeTrack(track.id)} aria-label={`Remove ${track.name}`}>
          ×
        </button>
      </div>

      {popoverOpen && track.kind === 'drum' && <DrumParamsPopover track={track} onClose={() => setPopoverOpen(false)} />}
      {popoverOpen && track.kind === 'synth' && <SynthParamsPopover track={track} onClose={() => setPopoverOpen(false)} />}
      {popoverOpen && track.kind === 'sampler' && (
        <SamplerConfigPopover track={track} onClose={() => setPopoverOpen(false)} />
      )}
    </div>
  );
}
