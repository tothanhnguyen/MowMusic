/**
 * audio-buffer-to-wav.ts — encodes an (offline-rendered) audio buffer as a
 * 16-bit PCM WAV file (spec §5.8). No external library needed: the WAV
 * container is a fixed 44-byte RIFF/WAVE header followed by interleaved
 * PCM samples.
 *
 * Accepts a minimal structural subset of the DOM `AudioBuffer` interface so
 * this module (and its tests) never need a real Web Audio context — a
 * plain object with the same shape works, which is what `Tone.Offline`
 * hands back in the browser and what tests fake in Node.
 */

/** Structural subset of `AudioBuffer` this encoder actually needs. */
export interface DecodedAudioBufferLike {
  numberOfChannels: number;
  length: number;
  sampleRate: number;
  getChannelData(channel: number): Float32Array;
}

const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
const PCM_FORMAT_CODE = 1; // 1 = linear PCM (WAVE_FORMAT_PCM)
const HEADER_SIZE = 44;

/** Writes a 4-character ASCII tag (e.g. 'RIFF') at `offset`. */
function writeAsciiTag(view: DataView, offset: number, tag: string): void {
  for (let i = 0; i < tag.length; i++) {
    view.setUint8(offset + i, tag.charCodeAt(i));
  }
}

/** Clamps a float sample to [-1, 1] and converts to a signed 16-bit int. */
function floatTo16BitPcm(sample: number): number {
  const clamped = Math.max(-1, Math.min(1, sample));
  return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
}

/**
 * Encodes `buffer` as a WAV file and returns the raw bytes.
 *
 * Supports 1 (mono) or 2 (stereo) channels. More channels than that are
 * rejected since the MVP never renders beyond stereo.
 */
export function audioBufferToWav(buffer: DecodedAudioBufferLike): ArrayBuffer {
  const { numberOfChannels, length, sampleRate } = buffer;

  if (numberOfChannels !== 1 && numberOfChannels !== 2) {
    throw new RangeError(
      `audioBufferToWav: expected 1 or 2 channels, got ${numberOfChannels}`
    );
  }

  const blockAlign = numberOfChannels * BYTES_PER_SAMPLE;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const fileSize = HEADER_SIZE + dataSize;

  const arrayBuffer = new ArrayBuffer(fileSize);
  const view = new DataView(arrayBuffer);

  // --- RIFF chunk descriptor (offsets 0-11) ---
  writeAsciiTag(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true); // ChunkSize = 4 + (8 + SubChunk1Size) + (8 + SubChunk2Size)
  writeAsciiTag(view, 8, 'WAVE');

  // --- "fmt " sub-chunk (offsets 12-35) ---
  writeAsciiTag(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size = 16 for PCM
  view.setUint16(20, PCM_FORMAT_CODE, true);
  view.setUint16(22, numberOfChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, BITS_PER_SAMPLE, true);

  // --- "data" sub-chunk (offsets 36-43, then raw PCM samples) ---
  writeAsciiTag(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < numberOfChannels; ch++) {
    channelData.push(buffer.getChannelData(ch));
  }

  let offset = HEADER_SIZE;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numberOfChannels; ch++) {
      view.setInt16(offset, floatTo16BitPcm(channelData[ch][i]), true);
      offset += BYTES_PER_SAMPLE;
    }
  }

  return arrayBuffer;
}
