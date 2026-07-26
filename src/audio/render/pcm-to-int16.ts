/**
 * pcm-to-int16.ts — pure helpers for MP3 encoding: convert Float32 PCM
 * (range [-1, 1]) to Int16 PCM, and split a channel's samples into
 * fixed-size frames (lamejs expects audio fed in chunks; 1152 samples is
 * the standard MPEG audio frame size).
 *
 * Kept dependency-free so it's unit-testable under Vitest's node
 * environment — the worker that uses it (mp3-encoder-worker.ts) can't run
 * there since it needs real Worker/lamejs runtime behavior.
 */

export const MP3_FRAME_SIZE = 1152;

/** Converts a single Float32 sample in [-1, 1] to a clamped Int16 value. */
export function floatSampleToInt16(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  return Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
}

/** Converts a full Float32Array PCM buffer to Int16Array, clamping out-of-range samples. */
export function floatToInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    output[i] = floatSampleToInt16(input[i]);
  }
  return output;
}

/**
 * Splits `pcm` into consecutive frames of `frameSize` samples (default
 * `MP3_FRAME_SIZE`). The final frame may be shorter than `frameSize` if
 * `pcm.length` isn't an exact multiple. Returns views (subarrays), not copies.
 */
export function framePcm(pcm: Int16Array, frameSize: number = MP3_FRAME_SIZE): Int16Array[] {
  if (frameSize <= 0) throw new RangeError('frameSize must be positive');
  const frames: Int16Array[] = [];
  for (let start = 0; start < pcm.length; start += frameSize) {
    frames.push(pcm.subarray(start, Math.min(start + frameSize, pcm.length)));
  }
  return frames;
}
