/**
 * app.tsx — top-level layout: 3 stacked zones (transport bar / main
 * tab area / mixer drawer). Tab content and mixer are placeholders
 * until phases 2–4 fill them in.
 */

import { useEffect } from 'react';
import { startEngineSync } from './audio/engine-sync';
import { AudioUnlockOverlay } from './components/common/audio-unlock-overlay';
import { Toast } from './components/common/toast';
import { PatternView } from './components/sequencer/pattern-view';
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
  const setActiveTab = useProjectStore((s) => s.setActiveTab);

  return (
    <div className={styles.app}>
      <TransportBar />

      <main className={styles.main}>
        <nav className={styles.tabs}>
          <button
            type="button"
            className={activeTab === 'pattern' ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab('pattern')}
          >
            Pattern
          </button>
          <button
            type="button"
            className={activeTab === 'song' ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab('song')}
          >
            Song
          </button>
        </nav>
        <div className={styles.tabContent}>
          {activeTab === 'pattern' ? <PatternView /> : /* Song mode arrangement — phase 4 */ null}
        </div>
      </main>

      <div className={styles.mixerDrawer}>{/* Mixer channel strips — phase 4 */}</div>

      <AudioUnlockOverlay />
      <Toast />
    </div>
  );
}
