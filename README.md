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

- **Chaturbate Radar Pro (v1.0.36.3)** — [Get Pro on Ko-fi](https://ko-fi.com/s/b55e78c4d1):
  - **Local AI Chat Co-Pilot (Theater Mode):** Works with your own local/LAN Ollama server — includes live `/embed/` room chat integration, `💡 Presets ▾` pop-up with **`⚡ AI Suggest`** (generates room/chat-tailored preset ideas), reply continuity from your prior messages, **Private Chat (PM) auto-drafting**, and safe 1-click `↙ Insert` (draft-only, never auto-sends).
  - **Audio Stage Mixer & Active Audio Pop-Out:** View and solo/mute all unmuted streams with thumbnail previews across Discover, Stage, and Theater.
  - **Multi-Page Discover & Theater Pagination**, **Private / Spy Show Filtering**, **Following Sync**, **Configurable Toolbars**, and **Global Stream Optimizer**.
- **Support / Tips:** [ko-fi.com/frozenfirez](https://ko-fi.com/frozenfirez)

## Verification

```bash
node --check chaturbate-radar.user.js
node --test tests/chaturbate-radar.test.mjs
```
