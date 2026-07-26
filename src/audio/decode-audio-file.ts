/**
 * decode-audio-file.ts — decodes raw audio bytes into an `AudioBuffer` via a
 * lazily-created, dedicated native `AudioContext`.
 *
 * Deliberately does NOT import 'tone': `sample-drop-zone.tsx` (UI) needs to
 * validate/decode an uploaded file — and surface a decode failure as a toast
 * — before any Tone.js instrument exists for its track, and the "UI never
 * imports 'tone'" rule only bans Tone.js itself. A decoded `AudioBuffer` is
 * plain data; `Tone.Sampler`/`Tone.Player` happily consume one regardless of
 * which `AudioContext` produced it. `AudioEngine` reuses this same helper
 * when re-hydrating a sample from IndexedDB, so there's exactly one decode
 * implementation in the app.
 */

let decodeContext: AudioContext | null = null;

function getDecodeContext(): AudioContext {
  if (!decodeContext) decodeContext = new AudioContext();
  return decodeContext;
}

/** Decodes an ArrayBuffer of encoded audio (WAV/MP3) into a playable AudioBuffer. Rejects on invalid/corrupt audio data. */
export async function decodeAudioFile(data: ArrayBuffer): Promise<AudioBuffer> {
  return getDecodeContext().decodeAudioData(data);
}
