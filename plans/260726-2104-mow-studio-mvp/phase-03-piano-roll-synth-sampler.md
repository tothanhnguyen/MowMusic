# Phase 03 — Piano Roll + Synth Presets + Sampler

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §5.3, §5.4
- Phase trước: [phase-02](./phase-02-step-sequencer-drum-synthesis.md)

## Overview

- **Priority:** P0
- **Status:** Not started
- 4 synth presets (bass/lead/pad/keys), piano roll overlay để vẽ note, sampler nhận file WAV/MP3 upload chơi pitched hoặc one-shot.

## Key Insights

- Note scheduling ghép vào scheduler 16n có sẵn: tại mỗi tick, tìm notes có `startStep === stepIndex` → `triggerAttackRelease(pitchToFreq, durationSteps * secondsPerSixteenth, time, velocity)` — không cần `Tone.Part` riêng, giữ 1 nguồn timing duy nhất
- Sampler pitched: `Tone.Sampler` với 1 mẫu tại rootNote — tự pitch-shift theo note. One-shot trên step grid: `Tone.Player` trigger thẳng
- Audio blobs KHÔNG nằm trong project JSON — lưu IndexedDB store `samples` (key = sampleId), decode khi load. Cần persistence tối thiểu ngay phase này (schema dùng chung phase 5)
- MIDI pitch trong data (`Note.pitch: number`), convert sang note-name/freq bằng util thuần — testable

## Requirements

- Piano roll overlay (chiếm main area, nút đóng về grid): rows = pitch C2–C6, cols = steps của pattern hiện tại; vẽ note bằng click-drag ngang (duration), kéo di chuyển, kéo mép phải resize, right-click/Backspace xóa, drag dọc trên note chỉnh velocity? — KHÔNG, velocity chỉnh bằng Alt+drag dọc (giữ đơn giản)
- Row piano bên trái click nghe preview pitch; hàng đen/trắng phân biệt màu nền nhẹ
- Synth track: chọn preset khi tạo, popover 4 knobs (cutoff, attack, release, volume-of-preset)
- Sampler track: drop zone nhận file → validate (WAV/MP3, ≤20MB) → decode → chọn mode `pitched` (rootNote) | `one-shot`; one-shot hiện trên step grid như drum, pitched mở piano roll

## Related Code Files

**Create:**

```
src/audio/instruments/synth-preset-factory.ts   — 4 presets Tone.js
src/audio/instruments/synth-preset-recipes.ts
src/audio/instruments/sampler-instrument.ts     — bọc Tone.Sampler / Tone.Player
src/audio/note-math.ts                          — midiToFreq, midiToName, stepsToSeconds
src/persistence/sample-blob-storage.ts          — idb: putSample, getSample, deleteSample
src/components/piano-roll/piano-roll-overlay.tsx
src/components/piano-roll/note-grid.tsx         — render + pointer interactions
src/components/piano-roll/note-rect.tsx
src/components/piano-roll/piano-keys-column.tsx
src/components/sampler/sample-drop-zone.tsx
src/components/sampler/sampler-config-popover.tsx
src/components/sequencer/synth-params-popover.tsx
tests/note-math.test.ts
tests/note-actions.test.ts
```

**Modify:**

```
src/audio/sequencer-scheduler.ts    — schedule notes cùng tick loop
src/audio/audio-engine.ts           — previewNote(trackId, pitch), loadSample(trackId, audioBuffer)
src/audio/engine-sync.ts            — sync synth/sampler tracks
src/store/project-store.ts          — note actions + addSynthTrack/addSamplerTrack
src/components/sequencer/pattern-view.tsx — track "+ Add" menu thêm synth/sampler; click synth/sampler track mở piano roll
```

## Implementation Steps

### Task 1: note-math + note store actions (TDD)

**Interfaces produces:**

```ts
// note-math.ts
midiToFreq(midi: number): number       // 69 → 440
midiToName(midi: number): string       // 60 → 'C4'
isBlackKey(midi: number): boolean
// store actions
addNote(patternId, trackId, note: Note): string      // reject overlap cùng pitch
moveNote(patternId, trackId, noteId, dPitch, dStep)  // clamp vào range/length
resizeNote(patternId, trackId, noteId, duration)     // min 1 step
deleteNote(patternId, trackId, noteId)
setNoteVelocity(patternId, trackId, noteId, v)
addSynthTrack(preset: SynthPresetId): string
addSamplerTrack(): string
setSynthParam(trackId, param, value)
setSamplerConfig(trackId, cfg: { sampleId?, mode: 'pitched'|'one-shot', rootNote? })
```

Lưu ý: `Note` cần thêm `id: string` — cập nhật `project-types.ts` + default project migration không cần (chưa có persistence version)

- [ ] Failing tests: midiToFreq(69)=440, midiToFreq(60)≈261.63; move clamp không âm step; resize min 1; addNote overlap cùng pitch cùng range → reject
- [ ] Implement → PASS; commit `feat: note math and piano roll store actions`

### Task 2: Synth presets + note scheduling

**Interfaces produces:** `createSynthPreset(preset: SynthPresetId, params): PitchedInstrument` với `{ triggerNote(freq, durSec, time, velocity), update(params), dispose() }`

- [ ] `synth-preset-recipes.ts`: bass = `MonoSynth` (filter lowpass, Q nhẹ); lead = `Synth` (sawtooth); pad = `PolySynth(Synth)` attack dài; keys = `PolySynth(FMSynth)`. Mỗi preset expose cutoff/attack/release map vào options
- [ ] Mở rộng `sequencer-scheduler.ts`: cùng tick cb, quét `pattern.notes[trackId]` có `startStep === stepIndex` → triggerNote. Note kéo dài qua cuối pattern → cắt tại cuối (KISS)
- [ ] Unit test mock: note C4 step 0 dur 4 @120bpm → triggerNote(261.63, 0.5, ...) đúng 1 lần/loop
- [ ] Manual: bassline 4 notes cùng drum beat — timing khớp, không click
- [ ] Commit `feat: synth presets with note scheduling`

### Task 3: Piano roll UI

- [ ] `piano-roll-overlay.tsx`: overlay absolute phủ main area (không phủ transport/mixer), header = tên track + preset + close (Esc)
- [ ] `note-grid.tsx`: pointer state machine — empty cell down+drag ngang = tạo note với duration; down trên note = move; down mép phải 6px = resize; right-click = delete; Alt+drag dọc trên note = velocity. Grid snap 1/16. Virtualize không cần (49 rows × 32 cols đủ nhẹ với memo)
- [ ] `piano-keys-column.tsx`: sticky trái, click → `audioEngine.previewNote`
- [ ] Playhead reuse `playhead-indicator` (cùng positionSixteenths)
- [ ] Manual checklist: vẽ/move/resize/xóa mượt; note đang phát khi playhead qua
- [ ] Commit `feat: piano roll overlay with note editing`

### Task 4: Sampler

- [ ] `sample-blob-storage.ts`: idb db `mow-studio`, store `samples` (blob + meta {name, duration}) — schema versioned, phase 5 thêm store `projects` cùng db
- [ ] `sample-drop-zone.tsx`: drag-drop + click chọn file; validate type (`audio/wav|audio/mpeg` + đuôi file), size ≤20MB → `decodeAudioData` → lưu blob idb + `setSamplerConfig`; lỗi → toast (tạo `src/components/common/toast.tsx` đơn giản: store list message, tự ẩn 4s)
- [ ] `sampler-instrument.ts`: mode pitched → `Tone.Sampler({ [rootNote]: buffer })`; one-shot → `Tone.Player`; expose cùng interface PitchedInstrument (one-shot bỏ qua pitch)
- [ ] `sampler-config-popover.tsx`: hiện tên file, mode toggle, rootNote picker (mono font), nút replace file
- [ ] One-shot sampler hiện như drum row trên step grid; pitched mở piano roll khi click
- [ ] Manual: upload kick WAV chơi one-shot; upload vocal chop chơi pitched trên piano roll; file 25MB → toast lỗi; reload page → sample còn (đọc lại từ idb khi init)
- [ ] Build + tests xanh; commit `feat: sampler with file upload`

## Todo List

- [ ] Task 1: note-math + note actions
- [ ] Task 2: Synth presets + scheduling
- [ ] Task 3: Piano roll UI
- [ ] Task 4: Sampler + upload + idb blobs

## Success Criteria

- Beat = drum + bassline + melody + sample chop, nghe đồng bộ
- Reload page sample không mất; tests + build xanh

## Risk Assessment

- **Pointer interactions phức tạp** → state machine rõ ràng trong note-grid, không rải handler; nếu quá 200 dòng tách `note-grid-interactions.ts`
- **decodeAudioData fail trên MP3 lạ** → try/catch + toast, không crash
- **PolySynth CPU** → giới hạn polyphony 8 voices/preset

## Security Considerations

- Validate file type bằng MIME + extension; size cap 20MB; không eval/execute nội dung file
- Tên file hiển thị qua React auto-escape

## Next Steps

Phase 4: mixer channel strips cho mọi track type đã có; song mode xếp patterns.
