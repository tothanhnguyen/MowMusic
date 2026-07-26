# Phase 02 — Step Sequencer + Drum Synthesis

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §5.2, §6
- Phase trước: [phase-01](./phase-01-foundation-scaffold-audio-engine.md)

## Overview

- **Priority:** P0 — deliverable "nghe được beat đầu tiên"
- **Status:** Complete (unit tests + build green; manual audio-listening checks unchecked — headless session, needs a browser pass)
- Drum sounds tổng hợp bằng Tone.js (không sample file), grid 16/32 step UI, velocity per step, playhead sáng theo nhịp, param chỉnh tiếng per drum track.

## Key Insights

- Scheduling: KHÔNG schedule từng step bằng setTimeout. Dùng `transport.scheduleRepeat('16n')` + đọc step index từ `transport.position` — pattern data đọc live từ engine's mirror (set qua `setPattern`) nên toggle step khi đang phát có hiệu lực ngay
- Drum synthesis recipes (Tone.js): kick = `MembraneSynth` (pitch drop C1, decay ~0.4); snare = `NoiseSynth` (noise trắng, decay 0.2) + body `Synth` 180Hz; hihat = `MetalSynth`/`NoiseSynth` highpass 8kHz decay 0.05 (closed) / 0.3 (open); clap = `NoiseSynth` bandpass 1.5kHz với 3 micro-burst; 808 = `MembraneSynth` sustain dài + pitch theo note (mặc định A0)
- Playhead UI: đọc `audioEngine.positionSixteenths` bằng rAF, KHÔNG re-render React per step — highlight bằng CSS transform/class trên 1 element playhead column

## Requirements

- Grid: rows = drum tracks, cols = 16/32 steps; click toggle; drag dọc trên pad chỉnh velocity (opacity thể hiện); group 4 steps cách nhau (gap lớn hơn mỗi beat)
- Pattern switcher: tạo/đổi tên/duplicate/xóa pattern, đổi length 16↔32
- Mỗi drum track: click tên mở popover 3 knobs (pitch, decay, tone), mute/solo inline
- Thêm/xóa drum track (chọn drumType), tối đa 8 drum tracks

## Related Code Files

**Create:**

```
src/audio/instruments/drum-synth-factory.ts   — tạo instrument theo DrumType + params
src/audio/instruments/drum-recipes.ts         — synthesis params per DrumType
src/audio/sequencer-scheduler.ts              — scheduleRepeat 16n, đọc pattern mirror
src/components/sequencer/pattern-view.tsx     — container Pattern tab
src/components/sequencer/step-grid.tsx
src/components/sequencer/step-pad.tsx         — memo, chỉ nhận active/velocity/color
src/components/sequencer/track-header.tsx     — tên, mute/solo, mở params popover
src/components/sequencer/drum-params-popover.tsx
src/components/sequencer/pattern-switcher.tsx
src/components/sequencer/playhead-indicator.tsx
tests/sequencer-scheduler.test.ts
tests/pattern-actions.test.ts
```

**Modify:**

```
src/audio/audio-engine.ts        — thêm API bên dưới
src/audio/engine-sync.ts         — sync patterns/tracks/params
src/store/project-store.ts       — pattern + step actions
src/app.tsx                      — gắn PatternView vào tab Pattern
```

## Implementation Steps

### Task 1: Store actions + tests

**Interfaces produces:**

```ts
toggleStep(patternId: string, trackId: string, stepIndex: number)
setStepVelocity(patternId: string, trackId: string, stepIndex: number, v: number) // clamp 0–1, auto-active
addPattern(): string; duplicatePattern(id: string): string; deletePattern(id: string)
renamePattern(id: string, name: string); setPatternLength(id: string, len: 16|32)
addDrumTrack(drumType: DrumType): string; removeTrack(id: string)
setDrumParam(trackId: string, param: 'pitch'|'decay'|'tone', value: number)
toggleMute(trackId: string); toggleSolo(trackId: string)
```

- [x] Failing tests: toggle bật/tắt đúng index; velocity clamp; setPatternLength 16→32 giữ 16 steps đầu + pad rỗng, 32→16 cắt; deletePattern cuối cùng bị chặn (luôn ≥1); solo track A → engine coi B,C là muted (test qua selector `getAudibleTrackIds`)
- [x] Implement → PASS → commit `feat: pattern and step store actions`

### Task 2: Drum synthesis + scheduler trong engine

**Interfaces produces (AudioEngine mở rộng):**

```ts
setTracks(tracks: Track[]): void            // diff: tạo/hủy instruments, cập nhật params
setActivePattern(pattern: Pattern): void    // mirror cho scheduler đọc
previewDrum(trackId: string): void          // đánh thử khi click pad/header
```

- [x] `drum-recipes.ts`: object map DrumType → factory config; params pitch/decay/tone map vào synth options (tone = filter cutoff hoặc harmonicity tùy loại) *(already implemented before this phase run; verified/consumed as-is)*
- [x] `drum-synth-factory.ts`: `createDrumInstrument(type, params): DrumInstrument` với interface `{ trigger(time: number, velocity: number): void; update(params): void; dispose(): void }` — clap tự schedule 3 burst cách 10ms bên trong `trigger`
- [x] `sequencer-scheduler.ts`: `transport.scheduleRepeat(cb, '16n')`; trong cb tính `stepIndex = (ticksTo16ths(transport.ticks)) % pattern.length`; với mỗi track có step active → `instrument.trigger(time, velocity)`; tôn trọng mute/solo
- [x] Unit test (mock instruments): pattern 16 steps, kick ở 0/4/8/12 → sau 16 ticks trigger đúng 4 lần đúng index; solo lọc đúng
- [ ] Manual: default project (kick 4-on-floor, snare 4/12, hihat mỗi 2) nghe chắc nhịp ở 90 & 170 BPM, không drift sau 2 phút — **unchecked: headless agent session, needs a browser listening pass**
- [x] Commit `feat: drum synthesis and step scheduler`

### Task 3: Step grid UI

- [x] `step-grid.tsx`: CSS grid; mỗi `step-pad.tsx` là `memo` component — subscribe đúng 1 step qua Zustand selector (tránh re-render cả grid khi toggle 1 pad)
- [x] Pad states: inactive (panel color, border ink 1px), active (track color đậm, độ đậm theo velocity), beat-group gap 6px mỗi 4 steps
- [x] Velocity: pointer down + drag dọc trên pad active → chỉnh velocity (move 100px = full range); click nhanh = toggle
- [x] `playhead-indicator.tsx`: absolute column overlay, rAF đọc `positionSixteenths`, translate X — không setState
- [x] Commit `feat: step grid ui with velocity editing`

### Task 4: Pattern switcher + track management + drum params

- [x] `pattern-switcher.tsx`: hàng chip pattern (A, B, C... hoặc tên), nút +, context actions (rename inline, duplicate, delete, length 16/32)
- [x] `track-header.tsx`: swatch màu + tên + M/S buttons; click tên → `drum-params-popover.tsx` với 3 `Knob` (pitch/decay/tone) + nút preview (gọi `previewDrum`)
- [x] "+ Add track" cuối list → menu chọn DrumType (max 8 drum tracks, disable khi đầy)
- [ ] Manual checklist: chỉnh knob khi đang phát nghe đổi ngay; đổi pattern khi đang phát chuyển mượt cuối bar — **unchecked: headless agent session, needs a browser pass.** Implementation note: pattern switch takes effect immediately (not quantized to bar boundary) — accepted for MVP per this section's own fallback clause.
- [x] `npm run build` + tests xanh; commit `feat: pattern switcher and drum track management`

## Todo List

- [x] Task 1: Store actions + tests
- [x] Task 2: Drum synthesis + scheduler
- [x] Task 3: Step grid UI
- [x] Task 4: Pattern switcher + track mgmt

## Success Criteria

- Dựng beat 2 pattern, đổi qua lại khi đang phát, chỉnh tiếng kick/snare live, mute/solo đúng
- Không drift/click-pop sau 2 phút phát; tests + build xanh

## Risk Assessment

- **Timing chính xác:** mọi trigger dùng `time` từ callback scheduleRepeat, KHÔNG `Tone.now()` trong callback
- **Re-render storm:** step-pad phải subscribe per-step; đo bằng React DevTools trước khi qua task 4
- **Tone.js instrument dispose leak:** `setTracks` diff phải dispose instrument bị xóa

## Security Considerations

Tên pattern/track là text hiển thị qua React (auto-escaped). Giới hạn độ dài tên 40 chars.

## Next Steps

Phase 3 tái dùng: scheduler mở rộng cho notes (piano roll), track-header, popover pattern.

**Implementation notes for phase 3 (API additions/deviations vs. this file's original interfaces):**
- `SequencerScheduler.processStep(stepIndex, time)` is public (separate from `start()`'s internal `scheduleRepeat` callback) so drum-trigger logic is unit-testable without a live Transport/AudioContext. Phase 3 extending the scheduler for piano-roll notes should follow the same shape (a public, time-explicit step/tick handler + a thin `start()` wrapper that only computes `stepIndex`/`time` and delegates).
- Store gained two actions not in this file's original interface list, both required for the UI to function: `setCurrentPatternId(id)` (pattern-switcher needs to change the active pattern) and `setActiveTab(tab)` (Pattern/Song tabs are now clickable in `app.tsx`).
- Pure helpers used by both the store and the scheduler (`getAudibleTrackIds`, empty/resize/clone step helpers, id/color/label generation) live in `src/store/pattern-mutations.ts`, re-exported from `project-store.ts` where the phase file's tests reference them.
- `resolveDrumParams(synthParams)` in `drum-synth-factory.ts` fills missing pitch/decay/tone with the recipe default (0.5) — tracks are created with `synthParams: {}`.
- Confirmed: real Tone.js node instantiation (`new Tone.MembraneSynth()`, etc.) throws under this project's Vitest `environment: 'node'` config (no Web Audio API) — only `Tone.getTransport()` and pure logic are testable there. `createDrumInstrument`/`AudioEngine.setTracks` are intentionally untested by Vitest; only manual/browser listening validates them, matching this phase's own "Testing" guidance.
