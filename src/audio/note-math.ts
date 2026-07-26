/**
 * note-math.ts — pure MIDI/timing math, no Tone.js dependency.
 *
 * Kept dependency-free (no 'tone' import) so it stays trivially unit
 * testable and reusable from both the audio engine and UI (piano roll,
 * step sequencer) without pulling in the audio runtime.
 */

/** MIDI note numbers are 0–127; used to bound-check inputs at the boundary. */
const MIDI_MIN = 0;
const MIDI_MAX = 127;

/** A4 = MIDI 69 = 440 Hz, the standard concert-pitch reference. */
const A4_MIDI = 69;
const A4_FREQ = 440;

/** Equal-temperament: each semitone is the 12th root of 2. */
const SEMITONE_RATIO = Math.pow(2, 1 / 12);

/** Note names in an octave, starting at C (MIDI note % 12 === 0 → 'C'). */
const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

/** Semitone offsets within an octave that correspond to black keys on a piano. */
const BLACK_KEY_OFFSETS = new Set([1, 3, 6, 8, 10]);

function assertValidMidi(midi: number, fnName: string): void {
  if (!Number.isFinite(midi)) {
    throw new RangeError(`${fnName}: midi must be a finite number, got ${midi}`);
  }
  if (midi < MIDI_MIN || midi > MIDI_MAX) {
    throw new RangeError(
      `${fnName}: midi ${midi} out of range [${MIDI_MIN}, ${MIDI_MAX}]`
    );
  }
}

/**
 * Converts a MIDI note number to frequency in Hz using 12-tone equal
 * temperament, referenced to A4 (MIDI 69) = 440 Hz.
 *
 * midiToFreq(69) === 440
 * midiToFreq(60) ≈ 261.6256 (middle C)
 */
export function midiToFreq(midi: number): number {
  assertValidMidi(midi, 'midiToFreq');
  return A4_FREQ * Math.pow(SEMITONE_RATIO, midi - A4_MIDI);
}

/**
 * Converts a MIDI note number to scientific pitch notation, e.g. 60 → 'C4'.
 * Octave numbering follows the common MIDI convention where MIDI 60 is C4
 * (octave = floor(midi / 12) - 1).
 */
export function midiToName(midi: number): string {
  assertValidMidi(midi, 'midiToName');
  const octave = Math.floor(midi / 12) - 1;
  const name = NOTE_NAMES[midi % 12];
  return `${name}${octave}`;
}

/**
 * True if the MIDI note corresponds to a black key on a piano keyboard
 * (i.e. its pitch class contains a sharp/flat: C#, D#, F#, G#, A#).
 */
export function isBlackKey(midi: number): boolean {
  assertValidMidi(midi, 'isBlackKey');
  return BLACK_KEY_OFFSETS.has(midi % 12);
}

/**
 * Converts a number of sequencer "steps" to seconds at a given BPM.
 * 1 step = 1/16 note. A quarter note = 60 / bpm seconds, and a
 * sixteenth note is a quarter of that.
 *
 * stepsToSeconds(4, 120) === 0.5 (four 16th-note steps = one beat at 120bpm)
 */
export function stepsToSeconds(steps: number, bpm: number): number {
  if (!Number.isFinite(steps) || steps < 0) {
    throw new RangeError(`stepsToSeconds: steps must be a non-negative finite number, got ${steps}`);
  }
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError(`stepsToSeconds: bpm must be a positive finite number, got ${bpm}`);
  }
  const secondsPerSixteenth = 60 / bpm / 4;
  return steps * secondsPerSixteenth;
}
