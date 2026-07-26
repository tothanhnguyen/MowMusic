/**
 * audio-unlock-overlay.tsx — full-screen gate that unlocks the
 * AudioContext on a real user gesture (browsers block autoplay).
 * Hidden once `audioReady` flips true in the store.
 */

import { useCallback, useState } from 'react';
import { audioEngine } from '../../audio/audio-engine';
import { useProjectStore } from '../../store/project-store';
import styles from './audio-unlock-overlay.module.css';

export function AudioUnlockOverlay() {
  const audioReady = useProjectStore((s) => s.audioReady);
  const setAudioReady = useProjectStore((s) => s.setAudioReady);
  const [starting, setStarting] = useState(false);

  const handleClick = useCallback(() => {
    if (starting) return;
    setStarting(true);
    audioEngine
      .init()
      .then(() => setAudioReady(true))
      .catch((error: unknown) => {
        // Keep the overlay visible so the user can retry the gesture.
        console.error('Failed to start audio engine:', error);
        setStarting(false);
      });
  }, [starting, setAudioReady]);

  if (audioReady) return null;

  return (
    <div className={styles.overlay} onClick={handleClick} role="button" tabIndex={0}>
      <span className={styles.text}>MOW — click to start</span>
    </div>
  );
}
