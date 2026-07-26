/**
 * knob.tsx — hardware-style SVG knob: 270° arc, vertical drag to change
 * value, double-click to reset to `defaultValue`. Pure UI, no Tone.js.
 */

import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import styles from './knob.module.css';

export interface KnobProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  size?: number;
  /** Value restored on double-click. Defaults to `min`. */
  defaultValue?: number;
}

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;
const ARC_RANGE = MAX_ANGLE - MIN_ANGLE;
/** Pixels of vertical drag to sweep the entire min–max range. */
const DRAG_RANGE_PX = 160;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function valueToAngle(value: number, min: number, max: number): number {
  const ratio = max === min ? 0 : (value - min) / (max - min);
  return MIN_ANGLE + ratio * ARC_RANGE;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(angleRad), y: cy + r * Math.sin(angleRad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function Knob({ value, min, max, onChange, label, size = 48, defaultValue = min }: KnobProps) {
  const [dragState, setDragState] = useState<{ startY: number; startValue: number } | null>(null);
  const pendingValueRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const flushChange = useCallback(() => {
    rafIdRef.current = null;
    if (pendingValueRef.current !== null) {
      onChange(pendingValueRef.current);
      pendingValueRef.current = null;
    }
  }, [onChange]);

  const scheduleChange = useCallback(
    (next: number) => {
      pendingValueRef.current = next;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(flushChange);
      }
    },
    [flushChange]
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragState({ startY: event.clientY, startValue: value });
    },
    [value]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (!dragState) return;
      const deltaY = dragState.startY - event.clientY;
      const next = clamp(dragState.startValue + (deltaY / DRAG_RANGE_PX) * (max - min), min, max);
      scheduleChange(next);
    },
    [dragState, max, min, scheduleChange]
  );

  const handlePointerUp = useCallback((event: ReactPointerEvent<SVGSVGElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragState(null);
  }, []);

  const handleDoubleClick = useCallback(() => {
    onChange(clamp(defaultValue, min, max));
  }, [defaultValue, max, min, onChange]);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 4;
  const needleLength = radius - 4;
  const angle = valueToAngle(value, min, max);

  return (
    <div className={styles.wrapper}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className={styles.knob}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        tabIndex={0}
      >
        <path d={describeArc(cx, cy, radius, MIN_ANGLE, MAX_ANGLE)} className={styles.track} />
        <path d={describeArc(cx, cy, radius, MIN_ANGLE, angle)} className={styles.fill} />
        <line
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy - needleLength}
          className={styles.needle}
          style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${cx}px ${cy}px` }}
        />
      </svg>
      <span className={styles.label}>{label}</span>
    </div>
  );
}
