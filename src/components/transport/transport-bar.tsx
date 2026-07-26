/**
 * transport-bar.tsx — top bar: logo, play/stop, record (placeholder,
 * enabled in phase 5), BPM, swing, metronome toggle, export slot
 * (placeholder, phase 5). UI only — reads/writes the store, never Tone.
 */

import { BPM_MAX, BPM_MIN, useProjectStore } from '../../store/project-store';
import { Knob } from '../common/knob';
import { BpmControl } from './bpm-control';
import styles from './transport-bar.module.css';

const DEFAULT_SWING = 0;

export function TransportBar() {
  const playing = useProjectStore((s) => s.playing);
  const setPlaying = useProjectStore((s) => s.setPlaying);
  const bpm = useProjectStore((s) => s.project.bpm);
  const setBpm = useProjectStore((s) => s.setBpm);
  const swing = useProjectStore((s) => s.project.swing);
  const setSwing = useProjectStore((s) => s.setSwing);
  const metronomeOn = useProjectStore((s) => s.metronomeOn);
  const setMetronome = useProjectStore((s) => s.setMetronome);

  return (
    <header className={styles.bar}>
      <span className={styles.logo}>MOW</span>

      <div className={styles.transportControls}>
        <button
          type="button"
          className={styles.playButton}
          onClick={() => setPlaying(!playing)}
          aria-label={playing ? 'Stop' : 'Play'}
        >
          {playing ? '■' : '▶'}
        </button>
        <button type="button" className={styles.recordButton} disabled aria-label="Record (coming soon)">
          {'●'}
        </button>
      </div>

      <BpmControl value={bpm} min={BPM_MIN} max={BPM_MAX} onChange={setBpm} />

      <Knob value={swing} min={0} max={1} defaultValue={DEFAULT_SWING} onChange={setSwing} label="Swing" />

      <button
        type="button"
        className={`${styles.metronomeButton} ${metronomeOn ? styles.metronomeOn : ''}`}
        onClick={() => setMetronome(!metronomeOn)}
        aria-pressed={metronomeOn}
      >
        Metro
      </button>

      <div className={styles.exportSlot} aria-hidden="true" />
    </header>
  );
}
