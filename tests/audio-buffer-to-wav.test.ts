import { describe, expect, it } from 'vitest';
import {
  audioBufferToWav,
  type DecodedAudioBufferLike,
} from '../src/audio/render/audio-buffer-to-wav';

const SAMPLE_RATE = 44100;

/** Minimal fake AudioBuffer so tests run in plain Node (no Web Audio API). */
function makeFakeBuffer(channels: Float32Array[]): DecodedAudioBufferLike {
  const length = channels[0].length;
  return {
    numberOfChannels: channels.length,
    length,
    sampleRate: SAMPLE_RATE,
    getChannelData: (channel: number) => channels[channel],
  };
}

function sineWave(seconds: number, freqHz: number): Float32Array {
  const length = Math.round(seconds * SAMPLE_RATE);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    data[i] = Math.sin((2 * Math.PI * freqHz * i) / SAMPLE_RATE);
  }
  return data;
}

function readAscii(view: DataView, offset: number, len: number): string {
  let str = '';
  for (let i = 0; i < len; i++) str += String.fromCharCode(view.getUint8(offset + i));
  return str;
}

describe('audioBufferToWav', () => {
  it('produces the expected byte length for a 1s stereo 44.1kHz buffer', () => {
    const left = sineWave(1, 440);
    const right = sineWave(1, 440);
    const wav = audioBufferToWav(makeFakeBuffer([left, right]));

    expect(wav.byteLength).toBe(44 + SAMPLE_RATE * 2 * 2);
  });

  it('writes correct RIFF/WAVE/fmt /data header magic and fields', () => {
    const mono = sineWave(0.01, 440);
    const wav = audioBufferToWav(makeFakeBuffer([mono]));
    const view = new DataView(wav);

    expect(readAscii(view, 0, 4)).toBe('RIFF');
    expect(readAscii(view, 8, 4)).toBe('WAVE');
    expect(readAscii(view, 12, 4)).toBe('fmt ');
    expect(readAscii(view, 36, 4)).toBe('data');

    expect(view.getUint32(16, true)).toBe(16); // fmt chunk size (PCM)
    expect(view.getUint16(20, true)).toBe(1); // PCM format code
    expect(view.getUint16(22, true)).toBe(1); // mono channel count
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
  });

  it('supports mono buffers', () => {
    const mono = sineWave(0.5, 220);
    const wav = audioBufferToWav(makeFakeBuffer([mono]));

    expect(wav.byteLength).toBe(44 + mono.length * 2);
  });

  it('clamps out-of-range samples to int16 extremes', () => {
    const data = new Float32Array([2, -2]);
    const wav = audioBufferToWav(makeFakeBuffer([data]));
    const view = new DataView(wav);

    expect(view.getInt16(44, true)).toBe(0x7fff);
    expect(view.getInt16(46, true)).toBe(-0x8000);
  });

  it('rejects buffers with more than 2 channels', () => {
    const ch = sineWave(0.01, 440);
    expect(() => audioBufferToWav(makeFakeBuffer([ch, ch, ch]))).toThrow(RangeError);
  });
});
