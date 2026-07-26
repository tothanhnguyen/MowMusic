/**
 * bpm-control.tsx — mono-font BPM readout. Vertical drag changes the
 * value ±1 per pixel; a plain click (no drag) opens a text input so
 * the exact BPM can be typed.
 */

import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import styles from './bpm-control.module.css';

export interface BpmControlProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** Pointer movement below this (px) on release counts as a click, not a drag. */
const DRAG_CLICK_THRESHOLD_PX = 3;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function BpmControl({ value, min, max, onChange }: BpmControlProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const dragRef = useRef<{ startY: number; startValue: number; moved: boolean } | null>(null);
  const pendingRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const flushChange = useCallback(() => {
    rafIdRef.current = null;
    if (pendingRef.current !== null) {
      onChange(pendingRef.current);
      pendingRef.current = null;
    }
  }, [onChange]);

  const scheduleChange = useCallback(
    (next: number) => {
      pendingRef.current = next;
      if (rafIdRef.current === null) rafIdRef.current = requestAnimationFrame(flushChange);
    },
    [flushChange]
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { startY: event.clientY, startValue: value, moved: false };
    },
    [value]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const deltaY = drag.startY - event.clientY;
      if (Math.abs(deltaY) > DRAG_CLICK_THRESHOLD_PX) drag.moved = true;
      scheduleChange(clamp(Math.round(drag.startValue + deltaY), min, max));
    },
    [min, max, scheduleChange]
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.currentTarget.releasePointerCapture(event.pointerId);
      const drag = dragRef.current;
      dragRef.current = null;
      if (drag && !drag.moved) {
        setDraft(String(value));
        setEditing(true);
      }
    },
    [value]
  );

  const commitDraft = useCallback(() => {
    const parsed = Number.parseInt(draft, 10);
    if (Number.isFinite(parsed)) onChange(clamp(parsed, min, max));
    setEditing(false);
  }, [draft, min, max, onChange]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') commitDraft();
      if (event.key === 'Escape') setEditing(false);
    },
    [commitDraft]
  );

  if (editing) {
    return (
      <input
        className={`${styles.control} ${styles.input} mono`}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={handleKeyDown}
        inputMode="numeric"
        aria-label="BPM"
      />
    );
  }

  return (
    <div
      className={`${styles.control} mono`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="spinbutton"
      aria-label="BPM"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
    >
      <span className={styles.value}>{value}</span>
      <span className={styles.unit}>BPM</span>
    </div>
  );
}
