# Phase 04 — Song Mode + Mixer + Effects

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §5.6, §5.7, §4
- Phase trước: [phase-03](./phase-03-piano-roll-synth-sampler.md)

## Overview

- **Priority:** P0
- **Status:** Not started
- Song mode: timeline xếp pattern clips theo bar + loop region. Mixer drawer: channel strip per track (fader/pan/mute/solo/meter) + FX chain (reverb, delay, EQ3, compressor) per track và master.

## Key Insights

- Song playback: KHÔNG schedule tất cả clip trước. Scheduler 16n hiện có tính `songStep = ticksTo16ths(transport.ticks)`; tại mỗi tick tìm clips chứa vị trí đó → tính step nội bộ pattern (`(songStep - clipStartStep) % pattern.length`) → trigger như pattern mode. Pattern clip lặp pattern nếu `lengthBars` dài hơn pattern
- Audio routing per track: `instrument → [fx1 → fx2 ...] → Panner → Gain(volume) → meterTap → masterBus`; masterBus = `[master fx chain] → Tone.Gain → destination`. Rebuild chain khi fx list đổi (đơn giản, chấp nhận click nhỏ khi edit chain — không đổi khi phát nhạc bình thường)
- Meter: `Tone.Meter` per track, UI đọc bằng rAF (cùng loop với playhead — 1 rAF duy nhất toàn app, tạo `src/hooks/use-raf-loop.ts` chia sẻ)
- AudioClip (thu âm/import) đã có trong types nhưng UI thu âm là phase 5 — phase này timeline chỉ render + phát PatternClip; code phát AudioClip viết luôn (Tone.Player start/stop theo transport seconds) để phase 5 chỉ cần tạo data

## Requirements

- Tab Song: track lanes ngang (mỗi pattern là 1 "hàng nguồn"? KHÔNG — lanes theo bar, clips tự do): timeline đơn giản 1 lane pattern-clips + N lanes audio-tracks. Pattern clips kéo từ palette pattern chips thả vào lane, kéo di chuyển theo bar snap, kéo mép resize (lặp pattern), delete
- Loop region: drag trên ruler đặt loop start/end; toggle loop
- Playhead + click ruler để seek (cả pattern mode không cần seek — chỉ song mode)
- Mixer drawer (đáy màn hình, kéo lên/thu gọn): strips mọi track + master strip phải; mỗi strip: fader dọc, pan knob, M/S, meter, nút FX mở panel chain
- FX panel per track: list 4 loại, bật/tắt, reorder không cần (thứ tự cố định: EQ → comp → delay → reverb), params: reverb {decay, wet}, delay {time-sync '8n'|'4n'|'8n.', feedback, wet}, EQ3 {low, mid, high dB}, compressor {threshold, ratio}

## Related Code Files

**Create:**

```
src/audio/effects/effect-chain-factory.ts    — build/rebuild chain từ EffectSettings[]
src/audio/effects/effect-recipes.ts          — map type → Tone node + param mapping
src/audio/track-channel.ts                   — instrument→fx→pan→gain→meter per track
src/audio/song-scheduler.ts                  — tick→clips→pattern step / audio clip start-stop
src/hooks/use-raf-loop.ts                    — 1 rAF chia sẻ (playhead + meters)
src/components/song/song-view.tsx
src/components/song/arrangement-timeline.tsx
src/components/song/pattern-clip-rect.tsx
src/components/song/audio-clip-rect.tsx      — render waveform tĩnh (canvas, computed 1 lần)
src/components/song/timeline-ruler.tsx       — bars + loop region drag + seek
src/components/song/pattern-palette.tsx
src/components/mixer/mixer-drawer.tsx
src/components/mixer/channel-strip.tsx
src/components/mixer/fader.tsx               — dọc, drag, dB scale
src/components/mixer/level-meter.tsx
src/components/mixer/fx-panel.tsx
tests/song-scheduler.test.ts
tests/arrangement-actions.test.ts
tests/effect-chain.test.ts
```

**Modify:**

```
src/store/project-store.ts     — arrangement + mixer + fx actions; playMode: 'pattern'|'song' (theo activeTab)
src/audio/audio-engine.ts      — setArrangement, setTrackMixer, setTrackEffects, setMasterEffects, seek(sixteenth), setLoop
src/audio/engine-sync.ts       — sync mới
src/audio/sequencer-scheduler.ts — refactor: tách "tick→trigger" core dùng chung với song-scheduler
src/app.tsx                    — tab Song + mixer drawer thật
```

## Implementation Steps

### Task 1: Arrangement store actions + song scheduler (TDD)

**Interfaces produces:**

```ts
addPatternClip(patternId, startBar, lengthBars): string
moveClip(clipId, startBar); resizeClip(clipId, lengthBars); deleteClip(clipId)
setLoopRegion(startBar, endBar | null); setPlayMode(m: 'pattern'|'song')
// song-scheduler.ts core:
resolveTick(songStep: number, arrangement: Clip[], patterns: Pattern[]):
  Array<{trackId, kind:'step'|'note', payload}>   // pure function, testable
```

- [ ] Failing tests: clip pattern 1 bar (16 steps) đặt bar 2, songStep 32 → trigger step 0; clip lengthBars 2 với pattern 16 steps → songStep trong bar 2 của clip lặp lại step 0–15; clips không chồng nhau trên cùng lane (move bị chặn/đẩy); loop region end > start
- [ ] Implement resolveTick thuần + store actions → PASS
- [ ] Wire vào engine: playMode 'song' → scheduler dùng resolveTick; seek + loop qua `transport.loop`, `loopStart/End` (đơn vị bar string `'2:0:0'`)
- [ ] Commit `feat: song arrangement scheduling`

### Task 2: Track channel routing + effects (TDD phần mapping)

**Interfaces produces:**

```ts
// track-channel.ts
class TrackChannel {
  constructor(instrument, masterBus: Tone.InputNode)
  setMixer({volume, pan, mute}): void
  setEffects(fx: EffectSettings[]): void    // rebuild chain
  get meterDb(): number
  dispose(): void
}
// effect-recipes.ts
createEffectNode(s: EffectSettings): { node: Tone.ToneAudioNode; update(params): void }
```

- [ ] `effect-recipes.ts`: reverb=`Tone.Reverb`, delay=`Tone.FeedbackDelay` (time nhận '8n' sync BPM), eq3=`Tone.EQ3`, compressor=`Tone.Compressor`. Unit test: param mapping đúng options (mock nhẹ hoặc instantiate thật trong happy-dom? — Tone cần AudioContext: dùng `standardized-audio-context-mock` HOẶC chỉ test pure mapping function `effectParamsToOptions` — chọn cách 2, KISS)
- [ ] `track-channel.ts` + refactor engine `setTracks` dùng TrackChannel; master bus + `setMasterEffects`
- [ ] Manual: bật reverb snare nghe đuôi; delay '8n' khớp BPM; mute/solo vẫn đúng sau refactor
- [ ] Commit `feat: per-track channels with effect chains`

### Task 3: Song mode UI

- [ ] `song-view.tsx` + `arrangement-timeline.tsx`: ruler top, lane pattern clips, lanes audio (render sẵn, trống); horizontal scroll, zoom cố định (32px/bar) — YAGNI zoom control
- [ ] `pattern-palette.tsx`: chips pattern (drag = HTML5 dnd hoặc pointer-based — dùng pointer-based cho đồng nhất với note-grid)
- [ ] Clip interactions: kéo thả snap bar, resize mép phải, right-click delete — tái dùng pattern state machine từ note-grid (extract chung `src/hooks/use-drag-interaction.ts` nếu trùng ≥70%)
- [ ] `timeline-ruler.tsx`: click seek, drag đặt loop, hiển thị loop region (accent color 20% opacity)
- [ ] Manual: xếp intro/verse/hook 8 bars, loop 4 bars giữa, playhead đúng, đổi tab Pattern↔Song đổi playMode
- [ ] Commit `feat: song mode timeline ui`

### Task 4: Mixer UI

- [ ] `mixer-drawer.tsx`: collapse (chỉ hàng tên + mini meter) ↔ expand (~240px); animate height 150ms
- [ ] `channel-strip.tsx`: fader (dB -60..+6, default 0, log taper), pan knob (reuse Knob), M/S, `level-meter.tsx` (canvas/div height, đọc engine qua use-raf-loop, peak hold 1s), nút FX
- [ ] `fx-panel.tsx`: popover/panel per track — 4 hàng effect cố định thứ tự EQ→Comp→Delay→Reverb, toggle + knobs params như Requirements; master strip bên phải dùng cùng component
- [ ] Manual checklist: kéo fader khi phát mượt không zipper noise (Gain ramp 20ms — `gain.rampTo(v, 0.02)`); meter phản hồi; FX toggle khi phát không crash
- [ ] Build + tests xanh; commit `feat: mixer drawer with channel strips and fx`

## Todo List

- [ ] Task 1: Arrangement + song scheduler
- [ ] Task 2: TrackChannel + effects
- [ ] Task 3: Song mode UI
- [ ] Task 4: Mixer UI

## Success Criteria

- Bài 8–16 bars từ ≥2 patterns, loop region hoạt động, mix có FX nghe rõ khác biệt, mọi track type qua mixer đúng
- Tests + build xanh; không audio glitch khi chỉnh mixer lúc phát

## Risk Assessment

- **Rebuild FX chain gây click khi phát** → chấp nhận cho MVP (edit chain hiếm khi phát); ramp gain quanh rebuild nếu tệ
- **`Tone.Reverb` cần generate impulse async** → `await reverb.ready` trước khi nối chain
- **Refactor scheduler regression** → tests phase 2/3 phải xanh lại sau refactor (chạy toàn bộ suite)

## Security Considerations

Không input mới ngoài số params (clamp theo range mỗi effect trong recipes).

## Next Steps

Phase 5: record vào AudioTrack lanes đã render sẵn; export render arrangement này offline.
