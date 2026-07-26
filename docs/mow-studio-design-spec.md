# Mow Studio — Design Spec

> Date: 2026-07-26 · Status: Approved by owner · Scope: MVP

## 1. Product Summary

Web-based beat making studio chạy hoàn toàn trong browser. "FL Studio thu nhỏ, gu BandLab": người dùng tạo beat bằng step sequencer + piano roll, thu âm vocal đè lên beat, mix với effects, export ra WAV/MP3. Không cần tài khoản, project lưu local.

**Target user:** người làm nhạc casual/semi-pro muốn phác beat nhanh, không muốn cài DAW nặng.

**Out of scope (MVP):** cloud/tài khoản, collaboration, loop library thương mại, MIDI hardware input, mobile layout, VST/plugin bên thứ ba.

## 2. Tech Stack

| Layer | Choice | Lý do |
|---|---|---|
| UI | React 19 + TypeScript + Vite | Ecosystem lớn, HMR nhanh |
| State | Zustand | Nhẹ, không boilerplate, selector-based re-render phù hợp UI nhiều control |
| Audio | Tone.js (bọc trong `AudioEngine`) | Transport scheduling chính xác, synth/effects/recorder có sẵn |
| Storage | IndexedDB (idb) + file `.mow` export | Autosave local, không cần backend |
| Styling | CSS variables + CSS modules | Design tokens tự chủ, không lệ thuộc framework UI có sẵn aesthetic riêng |

## 3. Architecture

```
┌─────────────────────────────────────────────┐
│ UI (React components)                       │
│   đọc state qua Zustand selectors           │
│   gọi actions (addNote, toggleStep, ...)    │
└──────────────┬──────────────────────────────┘
               ▼
┌─────────────────────────────────────────────┐
│ Store (Zustand) — project state là JSON thuần│
│   patterns, notes, tracks, mixer, songArrang │
└──────────────┬──────────────────────────────┘
               │ engine-sync (subscribe, one-way)
               ▼
┌─────────────────────────────────────────────┐
│ AudioEngine (plain TS class, wraps Tone.js) │
│   Transport · Instruments · Effects chains  │
│   Recorder · Offline renderer               │
└─────────────────────────────────────────────┘
```

**Quy tắc cứng:**
- UI KHÔNG import Tone.js trực tiếp — mọi tương tác audio qua `AudioEngine`.
- Project state là JSON thuần (serialize được), audio blobs (recording, sample) lưu riêng trong IndexedDB, tham chiếu bằng id.
- `engine-sync` layer subscribe store → đẩy diff xuống engine. Engine không đọc store trực tiếp.

Lợi ích: test engine không cần UI; sau này wrap Tauri hoặc thay Tone.js không đụng UI.

## 4. Data Model (project state)

```ts
Project {
  id, name, bpm, swing,
  tracks: Track[]          // thứ tự = thứ tự hiển thị
  patterns: Pattern[]      // mỗi pattern chứa data cho mọi track
  arrangement: Clip[]      // song mode: pattern clips + audio clips trên timeline
  masterEffects: EffectSettings[]
}
Track =
  | DrumTrack   { drumType: kick|snare|hihat|clap|tom808, synthParams }
  | SynthTrack  { preset: bass|lead|pad|keys, synthParams }
  | SamplerTrack{ sampleId, rootNote, playbackParams }
  | AudioTrack  { /* chứa audio clips từ thu âm/import */ }
Track chung: id, name, color, volume, pan, mute, solo, effects: EffectSettings[]
Pattern { id, name, length: 16|32, steps: {trackId: StepData[]}, notes: {trackId: Note[]} }
Note { pitch, startStep, duration, velocity }   // piano roll, resolution 1/16
Clip = PatternClip { patternId, startBar, lengthBars } | AudioClip { blobId, startBar, offsetSec, durationSec, gainDb }
EffectSettings { type: reverb|delay|eq3|compressor, params, enabled }
```

## 5. Features

### 5.1 Transport
Play/stop/record, BPM 40–240, swing, metronome toggle, vị trí playhead. Space = play/stop.

### 5.2 Step Sequencer (Pattern mode)
- Grid 16/32 steps × drum tracks, velocity per step (click-drag dọc)
- Drum sounds tổng hợp bằng Web Audio (qua Tone.js MembraneSynth/NoiseSynth + tùy chỉnh): kick, snare, hihat (closed/open), clap, 808 bass. Không ship file sample → app có tiếng ngay khi mở
- Mỗi drum track có vài param chỉnh tiếng (pitch, decay, tone)

### 5.3 Piano Roll
- Mở như panel lớn khi click track synth/sampler
- Vẽ/xóa/kéo note, resize duration, velocity; grid snap 1/16; range ≥ 4 octaves
- 4 synth presets từ Tone.js: bass (MonoSynth), lead (Synth), pad (PolySynth), keys (FMSynth) — mỗi preset expose 3-5 param (cutoff, attack, release, ...)

### 5.4 Sampler
- Drag-drop WAV/MP3 (giới hạn 20MB/file) → decode, lưu IndexedDB
- Chơi pitched trên piano roll (root note config) hoặc one-shot trên step sequencer

### 5.5 Thu âm
- `getUserMedia` mic → MediaRecorder → AudioClip trên AudioTrack
- Bù latency: dùng `AudioContext.outputLatency` + baseLatency dịch clip về sớm tương ứng; cho phép nudge tay ±ms
- Mic denied/không có → toast hướng dẫn, app vẫn hoạt động phần còn lại

### 5.6 Song Mode
- Timeline theo bar: kéo pattern thành clip, sắp xếp; audio clips (thu âm/import) nằm trên audio tracks cùng timeline
- Loop region, playhead follow

### 5.7 Mixer
- Panel dưới cùng kéo lên/thu gọn: mỗi track 1 channel strip (fader volume, knob pan, mute/solo, meter)
- Effects per track + master: reverb, delay (sync BPM), EQ 3-band, compressor — bật/tắt, vài param mỗi effect

### 5.8 Export
- `Tone.Offline` render toàn arrangement → WAV (luôn có) + MP3 (encode bằng lamejs)
- Progress indicator, tên file = tên project

### 5.9 Persistence
- Autosave IndexedDB mỗi 30s + `beforeunload`
- Project browser đơn giản (list, open, rename, delete, duplicate)
- Export/import file `.mow` = zip(project.json + audio blobs)

## 6. UI / Design System — "Analog warm"

Cảm hứng: hardware synth cổ (Teenage Engineering OP-1, Roland). Nguyên tắc: tiết chế, chất liệu, không neon/gradient lòe loẹt.

**Tokens:**
- Nền kem ấm `#EDE6DA`, panel `#E3DACA`, chữ đen than `#26221B`, accent cam đất `#C8501E`
- Track colors (đất, muted): rêu `#6B7A4F`, gạch `#B0563B`, mù tạt `#C99A2E`, xanh đá `#4E6E78`, tím đất `#7A5C6E`
- Type: grotesque (Inter/Space Grotesk) cho label; mono (JetBrains Mono/Space Mono) cho số liệu BPM/time/step
- Radius nhỏ (2-4px), shadow gần như phẳng, border 1px đậm thay vì shadow

**Layout một màn hình, không routing:**
```
┌────────────────────────────────────────────┐
│ Transport bar: logo · play/stop/rec · BPM  │
│                swing · metronome · export  │
├────────────────────────────────────────────┤
│ Tabs: [Pattern] [Song]                     │
│                                            │
│   Pattern mode: step grid + track list     │
│   Song mode: arrangement timeline          │
│   (Piano roll = overlay panel khi click    │
│    track synth/sampler)                    │
├────────────────────────────────────────────┤
│ Mixer (collapse/expand drawer)             │
└────────────────────────────────────────────┘
```

**Chi tiết:** knob SVG xoay kiểu hardware (drag dọc để chỉnh), step pad sáng ấm khi active + nhấp nháy theo playhead, transition ngắn (≤150ms) và có mục đích.

## 7. Error Handling

| Tình huống | Xử lý |
|---|---|
| AudioContext bị chặn autoplay | Overlay "Click to start" đầu session để unlock |
| Mic permission denied | Toast + hướng dẫn mở lại quyền; các tính năng khác vẫn chạy |
| File upload sai định dạng/quá 20MB | Toast lỗi rõ ràng, không crash |
| Decode audio fail | Toast + bỏ qua file |
| IndexedDB đầy/lỗi | Cảnh báo + gợi ý export `.mow` backup |
| Đóng tab giữa chừng | Autosave `beforeunload` |

## 8. Testing

- **Unit (Vitest):** serialize/deserialize project, store actions, engine scheduling logic (mock Tone), latency-compensation math, `.mow` pack/unpack
- **Manual checklist mỗi phase:** audio thật (timing, không click/pop), thu âm khớp beat, export nghe đúng với playback
- Không e2e cho MVP (UI audio khó automate, YAGNI)

## 9. Build Phases

1. **Foundation** — Vite scaffold, design tokens, AudioEngine skeleton + Transport (play/stop/BPM/metronome)
2. **Step sequencer** — drum synthesis + grid UI → nghe được beat đầu tiên
3. **Piano roll + sampler** — synth presets, note editing, sample upload
4. **Song mode + mixer + effects** — arrangement, channel strips, FX chains
5. **Recording + export + persistence** — thu âm, render WAV/MP3, autosave + `.mow`

Mỗi phase kết thúc ở trạng thái chạy được, demo được.
