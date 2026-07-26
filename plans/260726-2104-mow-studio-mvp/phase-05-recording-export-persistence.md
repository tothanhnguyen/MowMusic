# Phase 05 — Recording + Export + Persistence

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §5.5, §5.8, §5.9, §7
- Phase trước: [phase-04](./phase-04-song-mode-mixer-effects.md)

## Overview

- **Priority:** P0 — hoàn thiện vòng đời: làm → thu → xuất → lưu
- **Status:** Not started
- Thu mic vào AudioTrack (bù latency), render WAV/MP3 offline, autosave IndexedDB + project browser + file `.mow`.

## Key Insights

- **Latency compensation:** clip thu được trễ so với beat nghe qua loa ≈ `ctx.baseLatency + (ctx.outputLatency||0)` + input latency (không đo được chính xác). Công thức: dịch clip sớm `baseLatency + outputLatency` giây, expose nudge tay ±200ms (slider) vì input latency thiết bị lệch nhau. Lưu `recordingOffsetSec` per clip
- **Record flow:** đếm nhịp dẫn 1 bar (metronome forced on) → transport start + MediaRecorder start, ghi `transport.seconds` tại thời điểm start → stop → blob → decode → AudioClip đặt tại đúng bar bắt đầu thu, trừ offset
- **Offline render:** `Tone.Offline(async (ctx) => {...}, durationSec)` yêu cầu dựng LẠI toàn bộ graph trong offline context — không tái dùng instance đang phát. Vì vậy engine cần `buildGraph(ctx-agnostic)` — đây là lý do mọi construct đi qua factories (đã đảm bảo từ phase 2–4). Duration = cuối clip xa nhất + 2s đuôi reverb
- **MP3:** lamejs encode từ PCM Int16 interleaved; chạy trong Web Worker tránh block UI
- **`.mow` file:** zip (fflate) chứa `project.json` + `samples/{id}.bin` + `recordings/{id}.bin` + `manifest.json {version: 1}`

## Requirements

- Nút record trên transport (enable từ phase này): chọn/tạo AudioTrack đích, count-in 1 bar, thu, dừng → clip hiện trên timeline với waveform
- Mic denied → toast hướng dẫn; không có AudioTrack → tự tạo
- Clip: gain, nudge ±200ms, delete; nghe lại đồng bộ beat
- Export: dialog chọn WAV/MP3 → progress → tải file `{projectName}.wav|.mp3`
- Autosave idb 30s (debounce sau thay đổi) + `beforeunload`; project browser: list/open/rename/delete/duplicate/new; import/export `.mow`
- idb lỗi/đầy → toast cảnh báo + gợi ý export `.mow`

## Related Code Files

**Create:**

```
src/audio/recording/mic-recorder.ts           — getUserMedia + MediaRecorder wrapper
src/audio/recording/latency-compensation.ts   — pure math, testable
src/audio/render/offline-renderer.ts          — Tone.Offline dựng graph + render
src/audio/render/audio-buffer-to-wav.ts       — PCM → WAV (tự viết ~60 dòng, không cần lib)
src/audio/render/mp3-encoder-worker.ts        — Web Worker lamejs
src/persistence/project-storage.ts            — idb store 'projects': save/load/list/delete
src/persistence/autosave.ts                   — debounce 30s + beforeunload
src/persistence/mow-file-format.ts            — pack/unpack zip
src/components/recording/record-controls.tsx  — arm track, count-in indicator
src/components/recording/clip-edit-popover.tsx — gain, nudge, delete
src/components/export/export-dialog.tsx
src/components/project/project-browser.tsx    — modal từ logo menu
tests/latency-compensation.test.ts
tests/mow-file-format.test.ts
tests/project-storage.test.ts                 — fake-indexeddb
```

**Modify:**

```
src/audio/audio-engine.ts       — record API + renderToBuffer
src/store/project-store.ts      — audio clip actions, project meta actions
src/components/transport/transport-bar.tsx — record button + export button + logo menu
src/components/song/audio-clip-rect.tsx    — waveform từ recorded buffer
```

## Implementation Steps

### Task 1: Recording (TDD phần math)

**Interfaces produces:**

```ts
// latency-compensation.ts
computeClipPlacement(input: {
  recordStartTransportSec: number; baseLatency: number; outputLatency: number; manualNudgeSec: number;
}): { clipStartSec: number }   // = recordStart - (base+output) + nudge, floor 0
// audio-engine.ts
async startRecording(targetTrackId: string): Promise<void>  // count-in 1 bar rồi thu
async stopRecording(): Promise<{ blob: Blob; recordStartTransportSec: number }>
// store
addAudioClip(trackId, clip: AudioClip): string
setClipGain(clipId, db); setClipNudge(clipId, sec); deleteClip(clipId) // deleteClip đã có phase 4 — dùng chung
```

- [ ] Failing tests `computeClipPlacement`: base 0.01 + output 0.03, start 4.0, nudge 0 → 3.96; floor 0; nudge -0.05 → 3.91
- [ ] `mic-recorder.ts`: `getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}})` (giữ chất giọng thật); MediaRecorder mime ưu tiên `audio/webm;codecs=opus`; permission denied → throw typed error → toast tại UI
- [ ] Record flow trong engine: force metronome 1 bar count-in (schedule trước transport start vị trí thu), UI đếm 4-3-2-1 trên record button
- [ ] Decode blob → lưu idb (store `recordings`, tái dùng sample-blob-storage pattern) → `addAudioClip` với placement từ công thức
- [ ] Manual: đeo tai nghe, thu vocal đè beat 90bpm → nghe lại khớp; chỉnh nudge nghe dịch
- [ ] Commit `feat: mic recording with latency compensation`

### Task 2: Offline render + export WAV/MP3

**Interfaces produces:** `renderToBuffer(project: Project, sampleBuffers: Map<string, AudioBuffer>): Promise<AudioBuffer>`; `audioBufferToWav(buf): ArrayBuffer`; worker message `{pcmLeft, pcmRight, sampleRate} → {mp3: ArrayBuffer}`

- [ ] `offline-renderer.ts`: `Tone.Offline` — trong callback dựng tracks/channels/fx/clips từ factories (mọi factory nhận context hiện hành của Tone — kiểm tra factories không gọi `Tone.getDestination()` cứng, dùng bus truyền vào). Duration = maxClipEnd + 2s
- [ ] `audio-buffer-to-wav.ts`: header RIFF + PCM16 interleave — unit test: buffer sine 1s 44.1kHz → bytes 44 + 44100×2×2, header đúng magic
- [ ] `mp3-encoder-worker.ts`: lamejs 128kbps; `export-dialog.tsx` hiện progress (render → encode), xong tạo `<a download>` blob URL, revoke sau click
- [ ] Manual: export bài phase 4 → nghe WAV giống playback (fx, mix đúng); MP3 mở được
- [ ] Commit `feat: offline render and wav/mp3 export`

### Task 3: Persistence + project browser + .mow

- [ ] `project-storage.ts` (idb store `projects`: {project JSON, updatedAt, name}); tests với `fake-indexeddb`: save→load roundtrip, list sorted by updatedAt, delete
- [ ] `autosave.ts`: subscribe store (debounce 2s sau thay đổi, tối đa mỗi 30s) + `beforeunload` sync save; status dot nhỏ trên transport (saved/saving)
- [ ] `project-browser.tsx`: modal từ click logo — list (tên, updated, duration ước lượng), open/rename/duplicate/delete/new; open → load JSON + fetch blobs idb → hydrate store + engine
- [ ] `mow-file-format.ts` (fflate): pack = zip{manifest.json, project.json, samples/*, recordings/*}; unpack validate version + JSON schema tối thiểu (try/catch → toast "file hỏng"); tests roundtrip pack→unpack deep-equal
- [ ] Import `.mow` từ project browser; export từ logo menu
- [ ] idb quota error (catch `QuotaExceededError`) → toast gợi ý export
- [ ] Manual: làm beat → đóng tab → mở lại còn nguyên; export `.mow` → xóa project → import lại đủ samples/recordings
- [ ] Full suite + build xanh; commit `feat: local persistence, project browser and .mow file`

### Task 4: Polish pass cuối MVP

- [ ] Rà error handling theo spec §7 (đủ toast các case), empty states (chưa có pattern clip nào ở Song → hint text)
- [ ] Keyboard: Space (đã có), R = record, E = export dialog
- [ ] Chạy manual checklist toàn app theo Definition of Done trong plan.md
- [ ] Chạy `code-reviewer` agent trên toàn codebase, xử lý findings correctness
- [ ] Commit `chore: mvp polish pass`

## Todo List

- [ ] Task 1: Recording + latency comp
- [ ] Task 2: Offline render + export
- [ ] Task 3: Persistence + browser + .mow
- [ ] Task 4: Polish + review

## Success Criteria

- Definition of Done (plan.md) pass đầy đủ end-to-end trên Chrome + 1 browser khác (Firefox/Safari)
- Toàn bộ tests xanh, build sạch

## Risk Assessment

- **Tone.Offline graph khác online** → mọi construct phải qua factories nhận context/bus — nếu phát hiện factory gọi destination cứng ở phase 2–4, sửa tại đây trước khi render
- **Safari MediaRecorder** hỗ trợ mp4/aac thay webm → chọn mimeType theo `MediaRecorder.isTypeSupported`
- **lamejs maintain kém** → fallback: chỉ WAV nếu encode fail, toast thông báo
- **beforeunload không kịp async idb** → giữ snapshot sync trong localStorage backup nhỏ (chỉ JSON, không blobs)

## Security Considerations

- Mic chỉ khi user bấm record; stop → `stream.getTracks().forEach(t => t.stop())` tắt hẳn indicator
- `.mow` import: validate manifest version + parse JSON trong try/catch, giới hạn file 200MB, không eval
- Blob URLs revoke sau dùng

## Next Steps (post-MVP, ngoài scope)

Cloud/tài khoản, share link, loop library, MIDI input, mobile layout.
