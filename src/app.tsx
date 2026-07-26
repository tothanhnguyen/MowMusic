/**
 * app.tsx — top-level layout: 3 stacked zones (transport bar / main
 * tab area / mixer drawer). Tab content and mixer are placeholders
 * until phases 2–4 fill them in.
 */

import { useEffect } from 'react';
import { startEngineSync } from './audio/engine-sync';
import { AudioUnlockOverlay } from './components/common/audio-unlock-overlay';
import { TransportBar } from './components/transport/transport-bar';
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts';
import { useProjectStore } from './store/project-store';
import styles from './app.module.css';

export function App() {
  useKeyboardShortcuts();

  useEffect(() => {
    const stopSync = startEngineSync();
    return stopSync;
  }, []);

  const activeTab = useProjectStore((s) => s.activeTab);

  return (
    <div className={styles.app}>
      <TransportBar />

      <main className={styles.main}>
        <nav className={styles.tabs}>
          <span className={activeTab === 'pattern' ? styles.tabActive : styles.tab}>Pattern</span>
          <span className={activeTab === 'song' ? styles.tabActive : styles.tab}>Song</span>
        </nav>
        <div className={styles.tabContent}>{/* Step grid / arrangement — phase 2+ */}</div>
      </main>

      <div className={styles.mixerDrawer}>{/* Mixer channel strips — phase 4 */}</div>

      <AudioUnlockOverlay />
    </div>
  );
}
