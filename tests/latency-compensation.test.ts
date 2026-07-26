import { describe, expect, it } from 'vitest';
import { computeClipPlacement } from '../src/audio/recording/latency-compensation';

describe('computeClipPlacement', () => {
  it('shifts clip earlier by base + output latency', () => {
    const result = computeClipPlacement({
      recordStartTransportSec: 4.0,
      baseLatency: 0.01,
      outputLatency: 0.03,
      manualNudgeSec: 0,
    });

    expect(result.clipStartSec).toBeCloseTo(3.96, 10);
  });

  it('applies a negative manual nudge on top of latency compensation', () => {
    const result = computeClipPlacement({
      recordStartTransportSec: 4.0,
      baseLatency: 0.01,
      outputLatency: 0.03,
      manualNudgeSec: -0.05,
    });

    expect(result.clipStartSec).toBeCloseTo(3.91, 10);
  });

  it('floors clip start at 0 when latency compensation would go negative', () => {
    const result = computeClipPlacement({
      recordStartTransportSec: 0.02,
      baseLatency: 0.01,
      outputLatency: 0.03,
      manualNudgeSec: 0,
    });

    expect(result.clipStartSec).toBe(0);
  });

  it('throws RangeError on NaN input', () => {
    expect(() =>
      computeClipPlacement({
        recordStartTransportSec: NaN,
        baseLatency: 0.01,
        outputLatency: 0.03,
        manualNudgeSec: 0,
      })
    ).toThrow(RangeError);
  });

  it('throws RangeError on non-finite (Infinity) input', () => {
    expect(() =>
      computeClipPlacement({
        recordStartTransportSec: 4.0,
        baseLatency: Infinity,
        outputLatency: 0.03,
        manualNudgeSec: 0,
      })
    ).toThrow(RangeError);
  });
});
