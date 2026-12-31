# Chaturbate Radar

![Chaturbate Radar Demo](docs/demo.gif)

Live Discover browser, multi-stream HLS previews, interactive Pie & XY filter charts, Multi-Cam Stage, Theater Mode, and local Watch History for Chaturbate. Runs standalone or side-by-side with Chaturbate Enhancer.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (or Violentmonkey).
2. Install from the raw userscript link:
   - [`chaturbate-radar.user.js`](https://raw.githubusercontent.com/frozenfirez11/chaturbate-radar/main/chaturbate-radar.user.js)

## Features

- **Discover Browser**:
  - Live multi-stream HLS previews (`Auto` center-rows, `Hover`, or `Off`).
  - Split-pane **Side Preview** and **🔍 Hover Zoom** popup.
  - Card footer controls below the thumbnail (`🔍` Zoom, `🔇` Audio / `Shift+Click` solo, `▶` Manual Live, `✕` Hide) plus `+ Stage` and `Open`.
  - Click any card thumbnail/video to launch full **Theater Mode**.
- **Advanced Filtering & Interactive Charts**:
  - Include/exclude **Tags**, **Countries**, **Stream Quality** (`4K`, `1080p`, `720p`, `SD`), and **Age** presets or custom ranges.
  - **📈 Interactive Pie & XY Charts**: Click any slice or bar to filter live rooms immediately.
- **Theater Mode**:
  - Full-width video + chat layout, `◀ Prev` / `☷ Streams` / `Next ▶` navigation (cycles Stage or Discover based on the active `☷ Streams` tab), `✓ In Stage` / `+ Stage` toggle, `🔍 Discover`, and `🎬 Stage`.
  - Keyboard shortcuts: `←` / `→` (Prev/Next), `M` (Mute/Unmute), `Esc` (Close).
- **🎬 Multi-Cam Stage**:
  - Watch up to 9 streams in `Stage (1+8)` or grid layouts (`2×2`, `4×2`, `2×4`, `3×3`) with named groups and drag-to-swap tiles.
- **📊 Watch History**:
  - 100% local time-spent tracking, 4 live charts, include/exclude history filtering, and JSON export/import.
- **⚙ Global Settings & User Guide**:
  - Accessible from Discover, Stage, Theater, or the Tampermonkey menu (`⚙ Settings & Guide`).
  - Persists open views (`Discover`, `Side Preview`, `Stage`, `Theater`, `☷ Streams` tab) across page refreshes.

## Permissions & Privacy

Chaturbate Radar requires **no `@connect` / cross-origin permissions** (`GM.xmlHttpRequest` is not used). All API calls are same-origin and HLS stream manifests use standard browser CORS. No data is sent to any third-party server.

## Get Pro & Support

- **Chaturbate Radar Pro (`v1.0.39.4`)** — [Get Pro on Ko-fi](https://ko-fi.com/s/b55e78c4d1):
  - **Local AI Chat Co-Pilot (Theater Mode):** Works with your own local/LAN Ollama server — Message Modes, 6 multi-select descriptor/action tag categories (`×` chips remembered per room), custom presets + `⚡ AI Suggest`, per-room tone & private notes, `1x`–`10x` variations, reply continuity, Private Chat (PM) auto-drafting, and safe 1-click `↙ Insert` (never auto-sends).
  - **Live Speech Translation (Theater Mode — Whisper / Speaches):** One-click `🌐 CC` real-time English captions (overlay or docked bar), **Silent / Muted Mode** (on by default via Web Audio), full spoken-language labels (`English (Original)`, `Russian → English`) + per-line `EN` / `RU→EN` badges, `↻ Load` model discovery, hallucination filtering, and `Only show non-English`.
  - **More Pro Extras:** One-click Picture-in-Picture (`⧉ PiP`) & ping pills, Private Local Favorites & Notes, JSON Backup & Restore, Performance Mode (`Auto`/`On`/`Off`), Active Audio Streams pop-out & solo mixer, Multi-Page Discover & Theater pagination, Private / Spy filtering, Following sync, configurable toolbars, Global Stream Optimizer, and an in-app **Ko-fi update notifier** (no auto-download).
- **Beta Testers Wanted (5 Free Pro Copies):** Looking for 5 testers to try the latest Pro build for free in exchange for honest bug reports and feature suggestions (no positive review required). Comment on the pinned GitHub Issue or the SleazyFork thread with your browser/OS and whether you use Ollama or Whisper/Speaches.
- **Support / Tips:** [ko-fi.com/frozenfirez](https://ko-fi.com/frozenfirez)

## Verification

```bash
node --check chaturbate-radar.user.js
node --test tests/chaturbate-radar.test.mjs
```
