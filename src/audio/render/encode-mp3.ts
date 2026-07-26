/**
 * encode-mp3.ts — spawns mp3-encoder-worker.ts as a module Web Worker and
 * wraps its message-based protocol in a Promise. Transfers the input PCM
 * buffers (no copy) and always terminates the worker once settled, so
 * callers (export-dialog.tsx) don't leak workers on repeated exports.
 */

import type { Mp3EncodeRequest, Mp3EncodeResponse } from './mp3-encoder-worker';

export type EncodeMp3Input = Mp3EncodeRequest;

/** Encodes PCM audio to a 128kbps MP3 ArrayBuffer via a background worker. */
export function encodeMp3(input: EncodeMp3Input): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./mp3-encoder-worker.ts', import.meta.url), {
      type: 'module',
    });

    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      fn();
    };

    worker.onmessage = (event: MessageEvent<Mp3EncodeResponse>) => {
      const data = event.data;
      if ('error' in data) {
        finish(() => reject(new Error(data.error)));
      } else {
        finish(() => resolve(data.mp3));
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      finish(() => reject(new Error(event.message || 'MP3 encoder worker crashed')));
    };

    const transfer: Transferable[] = [input.pcmLeft.buffer];
    if (input.pcmRight) transfer.push(input.pcmRight.buffer);

    worker.postMessage(input, transfer);
  });
}
