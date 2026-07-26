# Mow Studio MVP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web beat-making studio: step sequencer + piano roll + recording + mixer/FX + export, chạy 100% trong browser, lưu local.

**Architecture:** React UI → Zustand store (JSON project state) → engine-sync → AudioEngine (plain TS class bọc Tone.js). UI không import Tone.js trực tiếp. Audio blobs lưu IndexedDB, tham chiếu bằng id.

**Tech Stack:** React 19, TypeScript, Vite, Zustand, Tone.js, idb, lamejs, fflate (zip .mow), Vitest.

**Spec:** [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md)

## Global Constraints

- UI KHÔNG import Tone.js trực tiếp — mọi audio qua `AudioEngine` (spec §3)
- Project state = JSON thuần, serialize được; blobs riêng trong IndexedDB (spec §3, §4)
- Design tokens "Analog warm": nền `#EDE6DA`, panel `#E3DACA`, chữ `#26221B`, accent `#C8501E` (spec §6)
- File naming: kebab-case; file code < 200 dòng, tách module khi phình
- BPM range 40–240; grid resolution 1/16; sample upload ≤ 20MB (spec §5)
- Không e2e test; unit test bằng Vitest cho logic thuần, manual checklist cho audio thật (spec §8)
- Sau mỗi phase: `npm run build` + `npx tsc --noEmit` sạch lỗi, app chạy được

## Phases

| # | Phase | Status | File |
|---|-------|--------|------|
| 1 | Foundation: scaffold, tokens, AudioEngine + Transport | Complete | [phase-01](./phase-01-foundation-scaffold-audio-engine.md) |
| 2 | Step sequencer + drum synthesis | Complete (manual audio checks pending) | [phase-02](./phase-02-step-sequencer-drum-synthesis.md) |
| 3 | Piano roll + synth presets + sampler | Complete (manual audio checks pending) | [phase-03](./phase-03-piano-roll-synth-sampler.md) |
| 4 | Song mode + mixer + effects | Not started | [phase-04](./phase-04-song-mode-mixer-effects.md) |
| 5 | Recording + export + persistence | Not started | [phase-05](./phase-05-recording-export-persistence.md) |

## Key Dependencies

- Phase 2–5 phụ thuộc AudioEngine skeleton + store từ Phase 1
- Phase 4 mixer áp dụng cho track types tạo ở Phase 2–3
- Phase 5 recording cần AudioTrack + timeline từ Phase 4; export render toàn arrangement Phase 4
- Trong mỗi phase, tasks tuần tự trừ khi ghi chú song song được

## Definition of Done (MVP)

Người dùng có thể: mở app → nghe metronome → dựng beat drum → thêm melody synth → upload sample → xếp bài ở Song mode → thu vocal khớp beat → mix với FX → export WAV/MP3 → đóng tab, mở lại project còn nguyên.
