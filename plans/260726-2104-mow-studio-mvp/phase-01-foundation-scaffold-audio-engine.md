# Phase 01 — Foundation: Scaffold, Design Tokens, AudioEngine + Transport

## Context Links

- Spec: [docs/mow-studio-design-spec.md](../../docs/mow-studio-design-spec.md) §2, §3, §4, §6
- Plan overview: [plan.md](./plan.md)

## Overview

- **Priority:** P0 — mọi phase sau phụ thuộc
- **Status:** Complete
- Scaffold Vite + React + TS, design tokens Analog warm, project store, AudioEngine skeleton với Transport (play/stop/BPM/swing/metronome), audio-unlock overlay.

## Key Insights

- Browser chặn AudioContext trước user gesture → bắt buộc overlay "Click to start" gọi `Tone.start()`
- Tone.js `Transport` (v15: `Tone.getTransport()`) lo scheduling; swing = `transport.swing` (0–1) + `swingSubdivision = '16n'`
- Store là source of truth; engine-sync subscribe và đẩy xuống engine — engine không giữ project state

## Requirements

- App chạy `npm run dev`, hiện layout khung (transport bar / tab area / mixer drawer placeholder) đúng tokens
- Play/stop bằng nút + Space; BPM 40–240 (drag hoặc gõ số); metronome click đúng nhịp; swing knob
- Vitest chạy được; test store + serialize pass

## Related Code Files

**Create:**

```
package.json, vite.config.ts, tsconfig.json, index.html
src/main.tsx
src/app.tsx                                  — layout khung 3 vùng
src/styles/design-tokens.css                 — CSS variables (§6)
src/styles/global.css                        — reset + base
src/store/project-types.ts                   — toàn bộ types §4
src/store/project-store.ts                   — Zustand store + actions transport
src/store/create-default-project.ts          — project mặc định (4 drum tracks, 1 pattern 16 steps)
src/audio/audio-engine.ts                    — facade class
src/audio/engine-sync.ts                     — store→engine subscription
src/audio/metronome.ts                       — click bằng Tone.Synth
src/components/transport/transport-bar.tsx
src/components/transport/bpm-control.tsx
src/components/common/knob.tsx               — SVG knob, drag dọc
src/components/common/audio-unlock-overlay.tsx
src/hooks/use-keyboard-shortcuts.ts          — Space = play/stop
tests/project-store.test.ts
tests/serialize.test.ts
```

## Implementation Steps

### Task 1: Scaffold + tokens + layout khung

**Interfaces produces:** CSS vars `--bg`, `--panel`, `--ink`, `--accent`, `--track-1..5`, `--font-ui`, `--font-mono`; layout `app.tsx` với 3 slot.

- [x] `npm create vite@latest . -- --template react-ts`; cài `zustand tone idb`; dev deps `vitest @types/node`
- [x] `design-tokens.css`:

```css
:root {
  --bg: #ede6da; --panel: #e3daca; --panel-raised: #f2ecdf;
  --ink: #26221b; --ink-muted: #6f6758; --accent: #c8501e;
  --track-1: #6b7a4f; --track-2: #b0563b; --track-3: #c99a2e;
  --track-4: #4e6e78; --track-5: #7a5c6e;
  --border: 1px solid #26221b; --radius: 3px;
  --font-ui: 'Space Grotesk', system-ui, sans-serif;
  --font-mono: 'Space Mono', ui-monospace, monospace;
}
```

- [x] `app.tsx`: grid rows `auto 1fr auto` — TransportBar / main area (placeholder tabs) / mixer drawer placeholder. Fonts qua Fontsource (`@fontsource/space-grotesk`, `@fontsource/space-mono`) — không dùng Google Fonts CDN
- [x] `npm run build` + `npx tsc --noEmit` sạch; commit `feat: scaffold vite app with analog-warm design tokens`

### Task 2: Types + store + tests

**Interfaces produces (mọi phase sau dùng):**

```ts
// project-types.ts — theo spec §4, các type chính:
export type DrumType = 'kick'|'snare'|'hihat-closed'|'hihat-open'|'clap'|'tom808';
export type SynthPresetId = 'bass'|'lead'|'pad'|'keys';
export interface StepData { active: boolean; velocity: number } // velocity 0–1
export interface Note { pitch: number; startStep: number; duration: number; velocity: number } // pitch = MIDI number
export interface TrackBase { id: string; name: string; color: string; volume: number; pan: number; mute: boolean; solo: boolean; effects: EffectSettings[] }
export type Track = DrumTrack | SynthTrack | SamplerTrack | AudioTrack; // discriminated union, field `kind`
export interface Pattern { id: string; name: string; length: 16|32; steps: Record<string, StepData[]>; notes: Record<string, Note[]> }
export interface Project { id: string; name: string; bpm: number; swing: number; tracks: Track[]; patterns: Pattern[]; arrangement: Clip[]; masterEffects: EffectSettings[] }
```

```ts
// project-store.ts — actions phase này:
setBpm(bpm: number)   // clamp 40–240
setSwing(v: number)   // 0–1
setPlaying(p: boolean)
setMetronome(on: boolean)
// state ngoài project: playing, metronomeOn, currentPatternId, activeTab: 'pattern'|'song'
```

- [x] Viết failing tests: `setBpm(300)` → clamp 240; `setBpm(10)` → clamp 40; default project có 4 drum tracks + 1 pattern 16 steps; `JSON.parse(JSON.stringify(project))` deep-equal project (serializable)
- [x] `npx vitest run` → FAIL → implement types + store + `create-default-project.ts` → PASS
- [x] Commit `feat: add project types and zustand store`

### Task 3: AudioEngine + Transport + metronome + engine-sync

**Interfaces produces:**

```ts
// audio-engine.ts
export class AudioEngine {
  async init(): Promise<void>            // gọi sau user gesture: Tone.start()
  play(): void; stop(): void             // stop → về đầu pattern/song
  setBpm(bpm: number): void
  setSwing(v: number): void
  setMetronome(on: boolean): void
  get positionSixteenths(): number       // cho playhead UI (đọc mỗi frame)
  dispose(): void
}
export const audioEngine = new AudioEngine(); // singleton
```

```ts
// engine-sync.ts
export function startEngineSync(): () => void
// subscribe store: bpm→setBpm, swing→setSwing, playing→play/stop, metronomeOn→setMetronome
```

- [x] `audio-engine.ts`: bọc `Tone.getTransport()`; metronome dùng `transport.scheduleRepeat` mỗi `'4n'`, click = `Tone.Synth` ngắn (freq 1000 downbeat / 800 còn lại, envelope decay 0.05)
- [x] `engine-sync.ts` dùng `store.subscribe` với selector so sánh từng field (Zustand `subscribeWithSelector` middleware)
- [x] `audio-unlock-overlay.tsx`: overlay full-screen chữ "MOW — click to start"; click → `audioEngine.init()` → ẩn overlay (state `audioReady` trong store)
- [ ] Manual test: metronome đều, đổi BPM live không giật, swing nghe được ở 16th clicks (bật metronome '16n' tạm để nghe — xóa sau) — **needs human listening in browser, not verifiable in this headless session**
- [x] Commit `feat: audio engine skeleton with transport and metronome`

### Task 4: Transport bar UI + knob + shortcuts

**Interfaces produces:** `<Knob value min max onChange label size?>` (SVG, drag dọc = chỉnh, double-click = reset default); `<BpmControl>` (mono font, drag dọc ±1/px, click để gõ số).

- [x] `transport-bar.tsx`: logo chữ "MOW", play/stop (▶/■), record placeholder (đỏ, disabled đến phase 5), BPM, swing knob, metronome toggle, chỗ trống cho export button (phase 5)
- [x] `knob.tsx`: SVG vòng cung 270°, kim chỉ, drag dọc (pointer capture), `onChange` throttle qua rAF
- [x] `use-keyboard-shortcuts.ts`: Space toggle play (ignore khi focus input)
- [ ] Manual checklist: Space hoạt động, BPM drag mượt, tab-focus không vỡ layout — **needs human verification in browser, not verifiable in this headless session**
- [x] `npm run build` sạch; commit `feat: transport bar with bpm control and knob component`

## Todo List

- [x] Task 1: Scaffold + tokens + layout
- [x] Task 2: Types + store + tests pass
- [x] Task 3: Engine + transport + metronome
- [x] Task 4: Transport bar UI + shortcuts

## Success Criteria

- `npm run dev` → overlay unlock → metronome chạy đúng BPM, swing/metronome toggle được, Space play/stop
- `npx vitest run` xanh; `npm run build` + `tsc --noEmit` sạch

## Risk Assessment

- **Tone.js v15 API khác docs cũ** (namespace `Tone.getTransport()` thay `Tone.Transport`) → dùng docs-seeker/context7 lấy docs đúng version khi implement
- **Zustand subscribe spam engine** → bắt buộc `subscribeWithSelector`, so sánh primitive

## Security Considerations

Không có input người dùng ngoài số BPM (clamp). Không secrets.

## Next Steps

Phase 2 dùng: `AudioEngine`, store types, `Knob`, playhead position.
