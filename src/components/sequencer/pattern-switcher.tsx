/**
 * pattern-switcher.tsx — row of pattern chips (click = switch, double
 * click = rename inline) plus duplicate/delete/length-16-32 actions for
 * whichever pattern is currently selected.
 *
 * Manual-only note: switching patterns mid-playback takes effect
 * immediately (not quantized to the next bar boundary) — acceptable
 * for MVP per phase-02 risk notes.
 */

import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useProjectStore } from '../../store/project-store';
import styles from './pattern-switcher.module.css';

export function PatternSwitcher() {
  const patterns = useProjectStore((s) => s.project.patterns);
  const currentPatternId = useProjectStore((s) => s.currentPatternId);
  const setCurrentPatternId = useProjectStore((s) => s.setCurrentPatternId);
  const addPattern = useProjectStore((s) => s.addPattern);
  const duplicatePattern = useProjectStore((s) => s.duplicatePattern);
  const deletePattern = useProjectStore((s) => s.deletePattern);
  const renamePattern = useProjectStore((s) => s.renamePattern);
  const setPatternLength = useProjectStore((s) => s.setPatternLength);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const current = patterns.find((p) => p.id === currentPatternId);

  function startRename(id: string, name: string): void {
    setRenamingId(id);
    setDraftName(name);
  }

  function commitRename(): void {
    if (renamingId) renamePattern(renamingId, draftName.trim() || 'Pattern');
    setRenamingId(null);
  }

  function handleRenameKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') commitRename();
    if (event.key === 'Escape') setRenamingId(null);
  }

  return (
    <div className={styles.switcher}>
      <div className={styles.chips}>
        {patterns.map((pattern) =>
          renamingId === pattern.id ? (
            <input
              key={pattern.id}
              className={styles.renameInput}
              autoFocus
              value={draftName}
              maxLength={40}
              onChange={(event) => setDraftName(event.target.value)}
              onBlur={commitRename}
              onKeyDown={handleRenameKeyDown}
            />
          ) : (
            <button
              key={pattern.id}
              type="button"
              className={`${styles.chip} ${pattern.id === currentPatternId ? styles.chipActive : ''}`}
              onClick={() => setCurrentPatternId(pattern.id)}
              onDoubleClick={() => startRename(pattern.id, pattern.name)}
              title="Click to select, double-click to rename"
            >
              {pattern.name}
            </button>
          )
        )}
        <button type="button" className={styles.addButton} onClick={() => addPattern()} aria-label="Add pattern">
          +
        </button>
      </div>

      {current && (
        <div className={styles.actions}>
          <button type="button" onClick={() => duplicatePattern(current.id)}>
            Duplicate
          </button>
          <button type="button" onClick={() => deletePattern(current.id)} disabled={patterns.length <= 1}>
            Delete
          </button>
          <div className={styles.lengthToggle}>
            <button
              type="button"
              className={current.length === 16 ? styles.lengthActive : ''}
              onClick={() => setPatternLength(current.id, 16)}
            >
              16
            </button>
            <button
              type="button"
              className={current.length === 32 ? styles.lengthActive : ''}
              onClick={() => setPatternLength(current.id, 32)}
            >
              32
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
