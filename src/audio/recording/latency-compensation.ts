/**
 * latency-compensation.ts — pure math for placing a recorded AudioClip on
 * the timeline (spec §5.5).
 *
 * When the user records, what they hear over speakers/headphones lags the
 * transport clock by roughly `baseLatency + outputLatency` (the browser's
 * AudioContext output pipeline delay). To make the recorded clip line up
 * with the beat the performer actually heard, the clip's start must be
 * moved *earlier* on the timeline by that same amount. Input latency
 * (mic → app) can't be measured reliably, so we additionally expose a
 * manual nudge (±200ms slider in the UI) the user can dial in by ear.
 */

export interface ClipPlacementInput {
  /** `transport.seconds` value captured at the moment recording started. */
  recordStartTransportSec: number;
  /** `AudioContext.baseLatency` (processing latency), in seconds. */
  baseLatency: number;
  /** `AudioContext.outputLatency` (device output latency), in seconds. */
  outputLatency: number;
  /** User-controlled manual correction, in seconds (positive or negative). */
  manualNudgeSec: number;
}

export interface ClipPlacementResult {
  /** Timeline position (transport seconds) the recorded clip should start at. */
  clipStartSec: number;
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`computeClipPlacement: ${name} must be a finite number, got ${value}`);
  }
}

/**
 * Computes where a just-recorded clip should sit on the timeline.
 *
 * Formula: `recordStart - (baseLatency + outputLatency) + manualNudge`,
 * floored at 0 (a clip can never start before the timeline origin).
 */
export function computeClipPlacement(input: ClipPlacementInput): ClipPlacementResult {
  const { recordStartTransportSec, baseLatency, outputLatency, manualNudgeSec } = input;

  assertFinite(recordStartTransportSec, 'recordStartTransportSec');
  assertFinite(baseLatency, 'baseLatency');
  assertFinite(outputLatency, 'outputLatency');
  assertFinite(manualNudgeSec, 'manualNudgeSec');

  const raw = recordStartTransportSec - (baseLatency + outputLatency) + manualNudgeSec;
  return { clipStartSec: Math.max(0, raw) };
}
