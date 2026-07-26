/**
 * step-pad.tsx — a single sequencer cell. `memo`-wrapped and subscribed
 * to exactly the one `StepData` it renders via a Zustand selector, so
 * toggling one step never re-renders the rest of the grid (store
 * actions preserve sibling step-object references — see
 * `project-store.ts`/`pattern-mutations.ts`).
 *
 * Click = toggle. Pointer-down-and-drag vertically on an *already
 * active* pad adjusts velocity instead (100px of drag = full 0–1 range).
 */

import { memo, useCallback, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useProjectStore } from '../../store/project-store';
import styles from './step-pad.module.css';

export interface StepPadProps {
  patternId: string;
  trackId: string;
  stepIndex: number;
  /** Track accent color (CSS color/var), applied as the pad's fill when active. */
  color: string;
  /** True for the 4th step of each beat group — adds a wider gap after it. */
  groupEnd: boolean;
}

const DEFAULT_VELOCITY = 0.8;
/** Pointer movement below this (px) counts as a click, not a velocity drag. */
const DRAG_CLICK_THRESHOLD_PX = 4;
/** Vertical drag distance (px) that sweeps the full 0–1 velocity range. */
const VELOCITY_DRAG_RANGE_PX = 100;

interface DragState {
  startY: number;
  startVelocity: number;
  wasActive: boolean;
  dragging: boolean;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export const StepPad = memo(function StepPad({ patternId, trackId, stepIndex, color, groupEnd }: StepPadProps) {
  const step = useProjectStore(
    (s) => s.project.patterns.find((p) => p.id === patternId)?.steps[trackId]?.[stepIndex]
  );
  const toggleStep = useProjectStore((s) => s.toggleStep);
  const setStepVelocity = useProjectStore((s) => s.setStepVelocity);
  const dragRef = useRef<DragState | null>(null);

  const active = step?.active ?? false;
  const velocity = step?.velocity ?? DEFAULT_VELOCITY;

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { startY: event.clientY, startVelocity: velocity, wasActive: active, dragging: false };
    },
    [active, velocity]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || !drag.wasActive) return; // dragging only adjusts velocity on an already-active step
      const deltaPx = drag.startY - event.clientY;
      if (Math.abs(deltaPx) > DRAG_CLICK_THRESHOLD_PX) drag.dragging = true;
      if (!drag.dragging) return;
      setStepVelocity(patternId, trackId, stepIndex, clamp01(drag.startVelocity + deltaPx / VELOCITY_DRAG_RANGE_PX));
    },
    [patternId, trackId, stepIndex, setStepVelocity]
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.releasePointerCapture(event.pointerId);
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag?.dragging) toggleStep(patternId, trackId, stepIndex);
    },
    [patternId, trackId, stepIndex, toggleStep]
  );

  return (
    <button
      type="button"
      className={`${styles.pad} ${groupEnd ? styles.groupEnd : ''}`}
      style={active ? { background: color, opacity: 0.35 + velocity * 0.65 } : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      aria-pressed={active}
      aria-label={`Step ${stepIndex + 1}${active ? `, velocity ${Math.round(velocity * 100)}%` : ', off'}`}
    />
  );
});
