/**
 * playhead-indicator.tsx — absolute overlay spanning the step columns of
 * `step-grid.tsx`. Position is driven by `requestAnimationFrame` reading
 * `audioEngine.positionSixteenths` directly and writing a CSS transform —
 * deliberately no React state/re-render per frame (spec risk: re-render
 * storm). The overlaid bar's own width equals one step (`100/length`%),
 * so `translateX(stepFraction * 100%)` — a percentage of the bar's own
 * box — lands exactly `stepFraction` steps to the right.
 */

import { memo, useEffect, useRef } from 'react';
import { audioEngine } from '../../audio/audio-engine';
import styles from './playhead-indicator.module.css';

export interface PlayheadIndicatorProps {
  /** Current pattern length (16 or 32) — the loop the playhead wraps within. */
  length: number;
}

export const PlayheadIndicator = memo(function PlayheadIndicator({ length }: PlayheadIndicatorProps) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId: number;

    const tick = () => {
      const position = audioEngine.positionSixteenths;
      const stepFraction = ((position % length) + length) % length;
      if (barRef.current) {
        barRef.current.style.transform = `translateX(${stepFraction * 100}%)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [length]);

  return (
    <div className={styles.overlay} style={{ gridColumn: '2 / -1', gridRow: '1 / -1' }} aria-hidden="true">
      <div ref={barRef} className={styles.bar} style={{ width: `${100 / length}%` }} />
    </div>
  );
});
