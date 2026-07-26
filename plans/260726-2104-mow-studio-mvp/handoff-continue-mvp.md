# Handoff — Tiếp tục Mow Studio MVP trên thiết bị khác

> Ngày: 2026-07-26 22:45 (+07). Session trước dừng giữa wave 4. Đọc file này + `plan.md` là đủ context để tiếp tục.

## Trạng thái hiện tại

- **Phase 1, 2, 3: Complete** (đã commit, status cập nhật trong plan.md + phase files)
- **Phase 4: chưa bắt đầu** — agent bị dừng trước khi viết file nào, KHÔNG có code dở của phase 4 trong repo
- **Phase 5: các module nền đã xong trước** (chi tiết dưới)
- Verify tại thời điểm handoff: `npx vitest run` **147/147 pass (14 files)**, `npx tsc --noEmit -p tsconfig.app.json` sạch, `npm run build` OK
- Commit cuối: `0736db9 feat: add latency compensation, wav encoder and mow file format`
- App chạy được (`npm run dev`): unlock overlay → step sequencer với drum tổng hợp + piano roll với 4 synth presets + sampler upload. CHƯA có: song mode, mixer/FX, thu âm, export, autosave/project browser.

## Files CHƯA COMMIT (working tree) — người dùng tự commit

Đây là sản phẩm dở của agent "MP3 worker + project storage" (bị dừng khi đang viết test). Code chính **hoàn chỉnh, compile sạch, không phá suite**:

- `src/audio/render/pcm-to-int16.ts` — float→int16 + framing thuần (CÓ test: `tests/mp3-encoder.test.ts`, pass)
- `src/audio/render/mp3-encoder-worker.ts` + `src/audio/render/encode-mp3.ts` — worker MP3 + wrapper
- `src/persistence/storage-error.ts`, `src/persistence/open-mow-database.ts` — StorageError + openDB dùng chung được extract ra (DRY)
- `src/persistence/project-storage.ts` — idb v2: stores `projects` + `recordings`
- `src/persistence/sample-blob-storage.ts` (modified) — refactor dùng 2 module chung trên
- `package.json`/`lock` (modified) — thêm dep MP3 encoder (xem package.json để biết lib nào được chọn)

**Việc dở còn thiếu của agent này (làm đầu tiên khi tiếp tục):**
1. Viết `tests/project-storage.test.ts` (fake-indexeddb đã có): save/load roundtrip, list sorted updatedAt desc, delete, migration v1→v2 giữ nguyên samples cũ
2. Verify build emit worker chunk + xác nhận lib MP3 bundle được qua Vite module worker (`npm run build` hiện OK nhưng chưa ai kiểm tra chunk worker/khả năng chạy thật)

## Việc còn lại (theo thứ tự)

### Wave A — hoàn thiện đuôi module (nhỏ, ~1 agent hoặc làm tay)
Mục 1–2 ở trên.

### Wave B — Phase 4: Song mode + Mixer + Effects (1 agent, chưa bắt đầu)
Theo `phase-04-song-mode-mixer-effects.md` đủ 4 tasks. **BẮT BUỘC đọc trước** mục "Implementation notes for phase 4" cuối `phase-03-piano-roll-synth-sampler.md`. Hai fact quan trọng nhất:
1. `SequencerScheduler` là **push-based** — không đọc live từ `Tone.getTransport()` (bpm/PPQ undefined dưới Vitest node env); mọi mở rộng song-mode phải push state vào (`scheduler.setBpm` là tiền lệ)
2. Mọi instrument hiện nối thẳng Destination qua helper `connectToDestination()` trong `audio-engine.ts` — `TrackChannel` (instrument → FX → Panner → Gain → meter → master bus) phải **thay toàn bộ** các call site đó; `TrackBase.volume/pan/mute/solo` hiện chưa có tác dụng thật
Yêu cầu thêm khi xong: viết mục "Implementation notes for phase 5" vào phase-04 file (graph construction để offline renderer dựng lại được, chỗ nào hard-reference Destination/transport).

### Wave C — Phase 5: Recording + Export + Persistence integration (1 agent)
Theo `phase-05-recording-export-persistence.md`. Các module nền ĐÃ CÓ SẴN, chỉ còn integration:
- Đã có: `computeClipPlacement` (latency), `audioBufferToWav`, `packMowFile/unpackMowFile` (fflate), `encodeMp3` worker, `project-storage` (idb v2), `sample-blob-storage`, `toast`
- Còn thiếu: `mic-recorder.ts` + record flow trong engine (count-in 1 bar, getUserMedia không echoCancellation, mimeType theo `MediaRecorder.isTypeSupported` — Safari dùng mp4/aac), `offline-renderer.ts` (`Tone.Offline` dựng lại graph qua factories), `autosave.ts` (debounce 2s/max 30s + beforeunload + localStorage JSON backup), UI: record-controls, clip-edit-popover (gain/nudge ±200ms), export-dialog (progress, WAV luôn có, MP3 fallback-được), project-browser (modal từ logo), import/export `.mow`
- Task 4 phase 5: polish pass (error states §7 spec, phím R/E, manual checklist Definition of Done) + chạy code-reviewer agent toàn codebase

### Cuối cùng
- Manual listening pass toàn app (các checkbox manual trong phase 1–3 vẫn unchecked — cần người nghe thật)
- Test trên Chrome + 1 browser khác (Firefox/Safari)

## Quy ước & ràng buộc (không đổi)

- UI KHÔNG import 'tone' — chỉ `src/audio/*`; trigger dùng `time` từ scheduler callback
- File < 200 dòng, kebab-case, TS strict; per-item Zustand selectors (tránh re-render grid)
- Design tokens analog-warm trong `src/styles/design-tokens.css` — flat, border mực 1px, transition ≤150ms, không neon/gradient
- Conventional commits, KHÔNG AI references, không push (user tự push)
- Sau mỗi phase: full `npx vitest run` + `npx tsc --noEmit -p tsconfig.app.json` + `npm run build` xanh
- Spec gốc: `docs/mow-studio-design-spec.md`; interface chi tiết từng task nằm trong phase files

## Cách orchestrate đã dùng (nếu muốn tiếp tục kiểu này)

Mỗi wave 2 agents song song với **file ownership tách biệt tuyệt đối**, chỉ 1 agent được commit/đụng git, agent kia chỉ viết file mới (main session commit hộ sau khi verify). Agent phải báo Status (DONE/DONE_WITH_CONCERNS/BLOCKED/NEEDS_CONTEXT) + API deviations để đưa vào prompt agent kế. Wave B và C còn lại **không nên chạy song song với nhau** (C phụ thuộc graph của B), nhưng trong lúc B chạy có thể cho agent phụ làm Wave A.

## Unresolved questions

- Lib MP3 nào đã được cài (check `package.json`) và có chạy thật trong browser worker chưa — chưa verify
- Pattern switch giữa lúc phát đang chuyển ngay lập tức (không quantize cuối bar) — chấp nhận MVP, cân nhắc sau
- `synth-params-popover` có 3 knobs (bỏ volume-of-preset vì chưa có gain-staging) — phase 4 xong mixer thì cân nhắc thêm lại hay thôi (YAGNI)
