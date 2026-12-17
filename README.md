<div align="center">

<img src="docs/assets/logo-icon.png" alt="Cliforge Logo" width="128" height="128" />

# CLIFORGE

**Automated YouTube Shorts, TikTok & X Clipping Studio for Windows PC**

*Ingest streams & videos with `yt-dlp` → Detect viral moments locally or with `ClipsAI` → Auto-cut & 9:16 reframe with animated captions → Schedule & publish through built-in Social Connectors → Monitor real-time multi-account analytics.*

[![Latest Release](https://img.shields.io/github/v/release/LONERXONE-ops/clipsforge?color=FF6D04&label=Latest%20Release&style=for-the-badge)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-64DBE8?style=for-the-badge&logo=windows)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/LONERXONE-ops/clipsforge/ci.yml?branch=main&style=for-the-badge&label=CI%20Build)](https://github.com/LONERXONE-ops/clipsforge/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-04141E?style=for-the-badge)](LICENSE)

[**Download Latest Windows App**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) · [**Changelog**](CHANGELOG.md) · [**OAuth Sharing Relay**](relay/README.md) · [**Contributing**](CONTRIBUTING.md)

</div>

---

## Automated Clipping Pipeline

Cliforge unifies the open-source **`yt-dlp` → `ClipsAI` → `Postiz`** workflow into a single self-contained Windows desktop application — no Docker stack, no manual FFmpeg PATH setup, and no terminal wrestling required for you or anyone you share the `.exe` with.

```mermaid
flowchart LR
    A["YouTube / Twitch / Local MP4 (yt-dlp)"] --> B["Fast Local Clipper OR ClipsAI Python Bridge"]
    B --> C["FFmpeg 9:16 Smart Reframe & Animated Captions"]
    C --> D["Clip Studio Review OR Full Autopilot"]
    D --> E["Built-in Scheduler & Auto-Slots"]
    E --> F["Social Connector Hub (YouTube • TikTok • X • Postiz)"]
    F --> G["Live Posts"]
    G --> H["Real-Time Multi-Account Analytics Monitor"]
```

---

## Core Features

| Module | What It Does |
| :--- | :--- |
| **Ingest & Channel Watchlist** | Bundles `yt-dlp` 1-click installer/updater + `FFmpeg`/`FFprobe`. Paste YouTube or Twitch links, drop local `.mp4` files, or configure **Autopilot Watchlists** that poll creators automatically and forge clips from every new upload. |
| **Dual Viral Clip Engine** | **Fast Local Engine** (default — instant caption parsing + FFmpeg `ebur128` audio energy peak scanning + 4-axis viral scoring that runs smoothly on 8 GB RAM with zero GPU) **plus** an authentic **Local `ClipsAI` Python Bridge** (`resources/clipsai_worker.py`) and optional **Groq / OpenAI / Gemini** hook boost. |
| **9:16 Clip Studio** | Live local video player, start/end trim controls, 4 framing layouts (**Smart 9:16 Crop** with horizontal pan, **Split-Screen Gaming/Cam**, **Blurred Cinema Pad**, **Original 16:9**), and burned-in animated word-highlighted `.ass` captions (**Forge Signature**, **Ember Pop**, **Hormozi Gold**, **Neon Cyber**, **Clean Minimal**). |
| **Built-in Social Connectors** | Connect accounts directly inside Cliforge via **1-Click Postiz Bridge** (single API key for YouTube, TikTok, X & Reels) **or** native OAuth 2.0 publishers for **YouTube Shorts** (resumable upload), **TikTok** (`FILE_UPLOAD` chunked binary), and **X** (API v2 chunked video). Tokens are encrypted locally via Windows DPAPI. |
| **Scheduler & System Tray** | Visual content calendar, peak daily auto-schedule slots (e.g., `09:00`, `14:00`, `19:30`), automatic retries, and quiet Windows System Tray operation. |
| **Social Account Analytics Monitor** | Tracks Views, Followers/Subscribers, Likes, Comments, Shares, Engagement Rate, 7D/14D/30D cross-platform velocity charts, Best Posting Hours, and Top Performing Clips Leaderboard — with per-account drilldown and 1-click Sandbox Demo preview. |
| **In-App Updates Section** | Checks `LONERXONE-ops/clipsforge` GitHub Releases automatically, displays full release notes, downloads the latest Windows `.exe` with a live progress bar, and installs with 1 click. |

---

## Official Brand Palette

Cliforge's desktop UI and signature burned-in captions are crafted around three core colors:

| Swatch | Name | Hex | Role |
| :---: | :--- | :--- | :--- |
| ![#04141E](https://placehold.co/24x24/04141E/04141E.png) | **Black Pearl** | `#04141E` | Deep obsidian canvas, cards & titlebar |
| ![#64DBE8](https://placehold.co/24x24/64DBE8/64DBE8.png) | **Turquoise Sea** | `#64DBE8` | Luminous borders, active telemetry, charts & cool highlights |
| ![#FF6D04](https://placehold.co/24x24/FF6D04/FF6D04.png) | **Flush Orange** | `#FF6D04` | Primary forge CTAs, viral scores, active indicators & spark accents |

---

## Download & Install (Windows x64)

Head to the [**Latest GitHub Release**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) and grab either:

1. **`Cliforge-Setup-1.1.0.exe`** — Standard Windows installer with Start Menu & Desktop shortcuts.
2. **`Cliforge-Portable-1.1.0.exe`** — Single-file portable app you can run immediately or share with friends.

### First Launch Quick Start
1. Open **Cliforge** and click **1-Click Install yt-dlp** on the Command Center (FFmpeg & FFprobe are already bundled).
2. Open **Social Connectors** to link your accounts (via **1-Click Postiz Bridge**, **Direct OAuth**, or **Load Demo Accounts** to explore the Analytics Monitor immediately).
3. Paste any YouTube or Twitch link in the top **Forge Bar** (or click **Import Local Video**) and start clipping!

---

## Sharing Cliforge With Others (Optional HTTPS OAuth Relay)

TikTok's Login Kit requires an HTTPS `redirect_uri` for production desktop distribution. This repository includes a zero-storage, 1-command Vercel bounce relay in [`relay/`](relay/README.md):

```bash
cd relay
npx vercel --prod
```

Paste your deployed HTTPS URL into **Social Connectors → Setup OAuth Keys / Relay** and every shared copy of Cliforge can sign in cleanly.

---

## Local Development & Building From Source

```bash
git clone https://github.com/LONERXONE-ops/clipsforge.git
cd clipsforge
npm install

# Initialize bundled desktop & media binaries if gated by npm allowScripts
node node_modules/esbuild/install.js
node node_modules/ffmpeg-static/install.js
node node_modules/electron/install.js

# Run desktop app locally
npm run start

# Typecheck & build shareable Windows installers into release/
npm run typecheck
npm run pack:win
```

### Optional: Authentic Local `ClipsAI` Python Engine (GPU PCs)
Cliforge works out of the box using its Fast Local Engine. If you have Python 3.10+ and an NVIDIA GPU and want to run the official `clipsai` repo directly through Cliforge's built-in bridge (`resources/clipsai_worker.py`):

```bash
pip install clipsai
pip install whisperx@git+https://github.com/m-bain/whisperx.git
```

Then switch to **Local ClipsAI Python** inside **Engine & Settings**.

---

## Release Automation

Every tagged release (`v*`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), automatically building fresh Windows `Setup` and `Portable` `.exe` artifacts and publishing them to GitHub Releases so all installed Cliforge apps see the update inside the **Updates** tab.

## License

MIT License — see [LICENSE](LICENSE).
