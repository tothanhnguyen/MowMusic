/**
 * sample-drop-zone.tsx — drag-drop or click-to-pick file upload for a
 * sampler track. Validates MIME + extension + size, decodes to verify the
 * file is actually playable audio, persists the blob to IndexedDB, then
 * wires it onto the track via `setSamplerConfig`. Every failure path shows
 * a toast and leaves the track/store untouched (spec §7).
 *
 * Decoding goes through `decode-audio-file.ts`, not 'tone' — this file
 * never imports Tone.js directly (hard rule).
 */

import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { decodeAudioFile } from '../../audio/decode-audio-file';
import { putSample } from '../../persistence/sample-blob-storage';
import { useProjectStore } from '../../store/project-store';
import type { SamplerMode } from '../../store/project-types';
import { useToastStore } from '../../store/toast-store';
import styles from './sample-drop-zone.module.css';

export interface SampleDropZoneProps {
  trackId: string;
  /** Mode to assign the new sample under; preserved as-is when replacing an existing sample. */
  currentMode: SamplerMode;
  currentRootNote: number;
}

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set(['audio/wav', 'audio/x-wav', 'audio/mpeg']);
const ACCEPTED_EXTENSIONS = ['.wav', '.mp3'];

function hasAcceptedExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function validateFile(file: File): string | null {
  if (!ACCEPTED_MIME_TYPES.has(file.type) || !hasAcceptedExtension(file.name)) {
    return `"${file.name}" isn't a WAV or MP3 file.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" is over the 20MB limit.`;
  }
  return null;
}

export function SampleDropZone({ trackId, currentMode, currentRootNote }: SampleDropZoneProps) {
  const setSamplerConfig = useProjectStore((s) => s.setSamplerConfig);
  const showToast = useToastStore((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File): Promise<void> {
    const validationError = validateFile(file);
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }

    setBusy(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = await decodeAudioFile(arrayBuffer);
      const sampleId = crypto.randomUUID();
      await putSample(sampleId, {
        blob: file,
        name: file.name,
        durationSec: buffer.duration,
        createdAt: Date.now(),
      });
      setSamplerConfig(trackId, { sampleId, mode: currentMode, rootNote: currentRootNote });
    } catch {
      showToast(`Couldn't read "${file.name}" — the file may be corrupt.`, 'error');
    } finally {
      setBusy(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files[0];
    if (file) void handleFile(file);
  }

  return (
    <div
      className={`${styles.zone} ${dragOver ? styles.dragOver : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
    >
      {busy ? 'Loading…' : 'Drop WAV/MP3 or click to choose'}
      <input
        ref={inputRef}
        type="file"
        accept="audio/wav,audio/mpeg,.wav,.mp3"
        className={styles.hiddenInput}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void handleFile(file);
        }}
      />
    </div>
  );
}
