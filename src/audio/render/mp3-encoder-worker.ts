/**
 * mp3-encoder-worker.ts — module Web Worker that encodes raw PCM audio to
 * 128kbps MP3 using lamejs, off the main thread (spec §5.5/§5.8 export).
 *
 * Protocol:
 *   in  → { pcmLeft: Float32Array; pcmRight: Float32Array | null; sampleRate: number }
 *   out → { mp3: ArrayBuffer } | { error: string }
 *
 * `pcmLeft`/`pcmRight` buffers should be transferred (not copied) by the
 * caller — see encode-mp3.ts. Mono input (pcmRight === null) encodes as a
 * single channel; stereo interleaves both channels via lamejs'
 * `encodeBuffer(left, right)`.
 *
 * Note: this file relies on the DOM lib (not "webworker") since the rest of
 * the app shares one tsconfig with DOM types (React app). `self` is cast to
 * a minimal local interface instead of `DedicatedWorkerGlobalScope` to avoid
 * mixing incompatible global lib declarations.
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import { floatToInt16, framePcm, MP3_FRAME_SIZE } from './pcm-to-int16';

const MP3_BITRATE_KBPS = 128;

export interface Mp3EncodeRequest {
  pcmLeft: Float32Array;
  pcmRight: Float32Array | null;
  sampleRate: number;
}

export type Mp3EncodeResponse = { mp3: ArrayBuffer } | { error: string };

interface WorkerLikeSelf {
  onmessage: ((event: MessageEvent<Mp3EncodeRequest>) => void) | null;
  postMessage: (message: Mp3EncodeResponse, transfer?: Transferable[]) => void;
}

function encode(request: Mp3EncodeRequest): ArrayBuffer {
  const { pcmLeft, pcmRight, sampleRate } = request;
  const channels = pcmRight ? 2 : 1;
  const encoder = new Mp3Encoder(channels, sampleRate, MP3_BITRATE_KBPS);

  const leftFrames = framePcm(floatToInt16(pcmLeft), MP3_FRAME_SIZE);
  const rightFrames = pcmRight ? framePcm(floatToInt16(pcmRight), MP3_FRAME_SIZE) : null;

  const chunks: Uint8Array[] = [];
  for (let i = 0; i < leftFrames.length; i++) {
    const chunk = rightFrames
      ? encoder.encodeBuffer(leftFrames[i], rightFrames[i])
      : encoder.encodeBuffer(leftFrames[i]);
    if (chunk.length > 0) chunks.push(chunk);
  }
  const tail = encoder.flush();
  if (tail.length > 0) chunks.push(tail);

  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged.buffer;
}

const workerSelf = self as unknown as WorkerLikeSelf;

workerSelf.onmessage = (event) => {
  try {
    const mp3 = encode(event.data);
    workerSelf.postMessage({ mp3 }, [mp3]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'MP3 encoding failed';
    workerSelf.postMessage({ error: message });
  }
};
