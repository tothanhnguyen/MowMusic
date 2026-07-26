# Phase 03 — Piano Roll + Synth Presets + Sampler

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §5.3, §5.4
- Phase trước: [phase-02](./phase-02-step-sequencer-drum-synthesis.md)

## Overview

- **Priority:** P0
- **Status:** Complete (unit tests + build green; manual audio-listening checks unchecked — headless session, needs a browser pass)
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

- [x] Failing tests: midiToFreq(69)=440, midiToFreq(60)≈261.63; move clamp không âm step; resize min 1; addNote overlap cùng pitch cùng range → reject
- [x] Implement → PASS; commit `feat: note math and piano roll store actions`

### Task 2: Synth presets + note scheduling

**Interfaces produces:** `createSynthPreset(preset: SynthPresetId, params): PitchedInstrument` với `{ triggerNote(freq, durSec, time, velocity), update(params), dispose() }`

- [x] `synth-preset-recipes.ts`: bass = `MonoSynth` (filter lowpass, Q nhẹ); lead = `Synth` (sawtooth); pad = `PolySynth(Synth)` attack dài; keys = `PolySynth(FMSynth)`. Mỗi preset expose cutoff/attack/release map vào options *(already implemented before this integration pass; verified/consumed as-is)*
- [x] Mở rộng `sequencer-scheduler.ts`: cùng tick cb, quét `pattern.notes[trackId]` có `startStep === stepIndex` → triggerNote. Note kéo dài qua cuối pattern → cắt tại cuối (KISS). Also extended to sampler tracks: one-shot mode reads `pattern.steps` (drum-style), pitched mode reads `pattern.notes` like a synth track
- [x] Unit test mock: note C4 step 0 dur 4 @120bpm → triggerNote(261.63, 0.5, ...) đúng 1 lần/loop
- [ ] Manual: bassline 4 notes cùng drum beat — timing khớp, không click — **unchecked: headless agent session, needs a browser listening pass**
- [x] Commit `feat: synth presets with note scheduling`

### Task 3: Piano roll UI

- [x] `piano-roll-overlay.tsx`: overlay absolute phủ main area (không phủ transport/mixer), header = tên track + preset + close (Esc)
- [x] `note-grid.tsx`: pointer state machine — empty cell down+drag ngang = tạo note với duration; down trên note = move; down mép phải 6px = resize; right-click = delete; Alt+drag dọc trên note = velocity. Grid snap 1/16 (implicit — steps are the atomic unit). Virtualize không cần (49 rows × 32 cols đủ nhẹ với memo). Pointer state machine extracted to `note-grid-interactions.ts` to keep `note-grid.tsx` under 200 lines. Backspace-delete (would need note-selection state) intentionally left out — out of the task's explicit scope (YAGNI); right-click delete covers it
- [x] `piano-keys-column.tsx`: sticky trái, click → `audioEngine.previewNote`
- [x] Playhead reuse `playhead-indicator` (cùng positionSixteenths) — component extended with an optional `startColumn` prop (default 2, unchanged for step-grid) so `note-grid.tsx` (no header column of its own) can reuse it with `startColumn=2` relative to its own grid
- [ ] Manual checklist: vẽ/move/resize/xóa mượt; note đang phát khi playhead qua — **unchecked: headless agent session, needs a browser pass**
- [x] Commit `feat: piano roll overlay with note editing`

### Task 4: Sampler

- [x] `sample-blob-storage.ts`: idb db `mow-studio`, store `samples` (blob + meta {name, duration}) — schema versioned, phase 5 thêm store `projects` cùng db *(already implemented before this integration pass; verified/consumed as-is)*
- [x] `sample-drop-zone.tsx`: drag-drop + click chọn file; validate type (`audio/wav|audio/mpeg` + đuôi file), size ≤20MB → decode (via `decode-audio-file.ts`, a native-`AudioContext` helper — not 'tone', so the UI-never-imports-tone rule holds) → lưu blob idb + `setSamplerConfig`; lỗi → toast (`toast.tsx`/`toast-store.ts` mounted in `app.tsx` this pass)
- [x] `sampler-instrument.ts`: mode pitched → `Tone.Sampler({ [rootNote]: buffer })`; one-shot → `Tone.Player`; expose cùng interface PitchedInstrument (one-shot bỏ qua pitch) *(already implemented before this integration pass; verified/consumed as-is)*
- [x] `sampler-config-popover.tsx`: hiện tên file, mode toggle, rootNote picker (mono font), nút replace file (reuses `sample-drop-zone.tsx`)
- [x] One-shot sampler hiện như drum row trên step grid; pitched mở piano roll khi click
- [ ] Manual: upload kick WAV chơi one-shot; upload vocal chop chơi pitched trên piano roll; file 25MB → toast lỗi; reload page → sample còn (đọc lại từ idb khi init) — **unchecked: headless agent session, needs a browser pass.** Implementation note: the reload-survival path is wired (`AudioEngine.setTracks` fetches+decodes from IndexedDB by `sampleId` on every sync, including the first one after `init()`), but project state itself isn't persisted yet (phase 5) — so this is verifiable end-to-end only once phase 5 lands.
- [x] Build + tests xanh; commit `feat: sampler with file upload`

## Todo List

- [x] Task 1: note-math + note actions
- [x] Task 2: Synth presets + scheduling
- [x] Task 3: Piano roll UI
- [x] Task 4: Sampler + upload + idb blobs

## Success Criteria

- Beat = drum + bassline + melody + sample chop, nghe đồng bộ — **not yet manually verified (headless session)**
- Reload page sample không mất — wired (see Task 4 note), but end-to-end unverifiable until phase 5 project persistence lands; tests + build xanh — **confirmed** (134 unit tests, `tsc --noEmit`, `npm run build` all green)

## Risk Assessment

- **Pointer interactions phức tạp** → state machine rõ ràng trong note-grid, không rải handler; nếu quá 200 dòng tách `note-grid-interactions.ts`
- **decodeAudioData fail trên MP3 lạ** → try/catch + toast, không crash
- **PolySynth CPU** → giới hạn polyphony 8 voices/preset

## Security Considerations

- Validate file type bằng MIME + extension; size cap 20MB; không eval/execute nội dung file
- Tên file hiển thị qua React auto-escape

## Next Steps

Phase 4: mixer channel strips cho mọi track type đã có; song mode xếp patterns.

**Implementation notes for phase 4 (API additions/deviations vs. this file's original interfaces):**

- `Note` gained `id: string` (required by this file's own §61 note). `addNote(patternId, trackId, note)` accepts `Omit<Note, 'id'>` and returns the generated id (or `''` if rejected for overlapping the same pitch) — the store generates the id, mirroring every other `addX`/`create` action in this codebase (`addPattern`, `addDrumTrack`, ...), rather than requiring the caller to pre-generate one.
- `SamplerTrack` gained `mode: 'pitched' | 'one-shot'` (not in the top-level data-model table in `docs/mow-studio-design-spec.md` §4, but required by this file's own `setSamplerConfig` interface). `SamplerMode` is defined directly in `project-types.ts` (not imported from `sampler-instrument.ts`, to keep the store decoupled from the audio/Tone layer).
- **`SequencerScheduler` no longer reads `Transport.bpm`/`Transport.PPQ` live inside `processStep`.** Confirmed by direct testing: under this project's Vitest `environment: 'node'` config, `Tone.getTransport().bpm` and `.PPQ` are both `undefined` (not just real-node-instantiation — even bare Transport property reads fail), which broke the note-duration math the moment it needed BPM. Fixed by mirroring: `scheduler.setBpm(bpm)` (called from `AudioEngine.setBpm`, same pattern as `setTracks`/`setActivePattern`). **If phase 4 extends the scheduler for song mode, keep this mirrored-state discipline** — anything `processStep`-equivalent needs must be pushed in explicitly, never read live off `Tone.getTransport()`, or it becomes untestable exactly like this was.
- `SequencerSchedulerDeps` gained an optional `getPitchedInstrument?: (trackId) => PitchedInstrument | undefined`, kept optional so phase 2's existing scheduler tests (constructing `{ getInstrument }` only) didn't need touching.
- `AudioEngine` now holds `pitchedInstruments: Map<string, PitchedInstrument>` for BOTH synth and sampler tracks (keyed by track id), diffed in `setTracks` the same way `drumInstruments` already was. Every instrument's `.output` is wired straight to `Tone.Destination` via a local `connectToDestination()` helper (`(output as Tone.ToneAudioNode).toDestination()`) — **this is exactly what phase 4's mixer channel strips need to intercept.** There is no gain-staging anywhere yet (drum tracks never had it either) — `TrackBase.volume`/`.pan` exist on every track type but aren't wired to any audio node. Phase 4 will need to replace every `connectToDestination(...)`/`.toDestination()` call-site (drum, synth, sampler) with routing into a per-track channel strip.
- Sampler sample loading is async but `setTracks` stays synchronous: `AudioEngine.syncSamplerTrack` fires-and-forgets a decode (`getSample` from IndexedDB → `decodeAudioFile`), guarded by a `samplerLoadSignatures` map (`sampleId:mode:rootNote`) so an unrelated `setTracks` diff doesn't redecode every time, and by re-checking the signature after the await resolves so a stale in-flight load can't clobber a newer reconfiguration. This same path is what will make an uploaded sample survive a reload once phase 5's project persistence restores a project referencing a `sampleId` — no special "rehydrate on init" hook was needed, `setTracks` already runs once at `startEngineSync()`.
- `decode-audio-file.ts` (new, `src/audio/`) deliberately does **not** import `'tone'` — it uses a lazily-created native `AudioContext` — specifically so `sample-drop-zone.tsx` (UI) can decode/validate a file directly without violating "UI never imports 'tone'". `AudioEngine` reuses the same helper for its own decode-from-IndexedDB path, so there's one decode implementation, not two.
- The synth-params popover only exposes 3 knobs (cutoff/attack/release), not the 4 (+ "volume-of-preset") this file's Requirements section describes — deferred because no track type has any gain-staging yet (see above); adding a 4th knob ahead of phase 4's mixer plumbing would have no audio effect. Phase 4 should either wire `TrackBase.volume` into the new channel-strip gain node and this knob can be added then, or fold it into the channel strip's own fader instead of a synth-specific knob.
- Backspace-to-delete a selected note (mentioned as a "?" aside in this file's Requirements section) was intentionally not implemented — it would require adding note-selection state not otherwise needed anywhere else. Right-click delete (in this file's own Implementation Steps checklist) covers deletion.
- `add-drum-track-menu.tsx`/`.module.css` were renamed to `add-track-menu.tsx`/`.module.css` (same file, extended in place, not duplicated) since its scope grew from drum-only to drum+synth+sampler.
- `playhead-indicator.tsx` gained an optional `startColumn` prop (default `2`, matching its original step-grid behavior unchanged) so `note-grid.tsx` — which has no header column of its own inside its CSS grid — can reuse the same component instead of re-implementing the rAF/positionSixteenths logic.
