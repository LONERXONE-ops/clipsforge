<div align="center">

<img src="docs/assets/logo-icon.png" alt="Cliforge Logo" width="120" height="120" />

# CLIFORGE

**Automated YouTube Shorts, TikTok & X Clipping Studio for Windows PC**

*Ingest streams & videos with `yt-dlp` → Detect viral moments locally or with `ClipsAI` → Auto-cut & 9:16 reframe with solid burned-in captions → Connect social accounts (Zero-Key Studio, Public Channel Monitor, OAuth, or Postiz) → Schedule posts & monitor real-time analytics.*

[![Latest Release](https://img.shields.io/github/v/release/LONERXONE-ops/clipsforge?color=1D4ED8&label=Latest%20Release&style=for-the-badge)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-000000?style=for-the-badge&logo=windows)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/LONERXONE-ops/clipsforge/ci.yml?branch=main&style=for-the-badge&label=CI%20Build)](https://github.com/LONERXONE-ops/clipsforge/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-172554?style=for-the-badge)](LICENSE)

[**Download Latest Windows App (v2.1.0)**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) · [**Changelog**](CHANGELOG.md) · [**OAuth Sharing Relay**](relay/README.md) · [**Contributing**](CONTRIBUTING.md)

</div>

---

## Automated Clipping Pipeline

Cliforge unifies the open-source **`yt-dlp` → `ClipsAI` → `Postiz`** workflow into one clean, shareable Windows desktop app — no Docker stack, no manual FFmpeg PATH setup, and no terminal wrestling required.

```mermaid
flowchart LR
    A["YouTube / Twitch / Local MP4 (yt-dlp)"] --> B["Fast Local Clipper OR ClipsAI Python Bridge"]
    B --> C["FFmpeg 9:16 Smart Reframe & Burned Captions"]
    C --> D["Clip Studio Review OR Full Autopilot"]
    D --> E["Scheduler & Daily Auto-Slots"]
    E --> F["Social Accounts (Studio Sign-In • Public Handle • OAuth • Postiz)"]
    F --> G["Multi-Account Analytics Monitor"]
```

---

## Key Features (`v2.1.0`)

| Module | What It Does |
| :--- | :--- |
| **Solid Architectural UI & Layout Controls** | Strictly flat, solid colors (**Pure Black `#000000`**, **Royal Dark Blue `#172554` / `#1D4ED8`**, **Crisp White `#FFFFFF`**) with custom dropdowns, sliding toggle switches, live status indicators, stable empty placeholders, and persistent subtle motion. Switch live between **Solid Black** and **Crisp White** canvases, **Expanded Sidebar** vs **Slim Icon Rail**, **Comfortable** vs **Compact** density, and **Bottom Pipeline Dock**. |
| **Ingest & Autopilot Watchlist** | 1-click `yt-dlp` binary installer/updater + bundled `FFmpeg`/`FFprobe`. Paste YouTube or Twitch links, import local `.mp4` files, or put channels on an automated polling Watchlist. |
| **Dual Viral Clipping Engine** | **Fast Local Engine** (instant caption parsing + FFmpeg `ebur128` audio peak scanning + 4-axis viral scoring that runs smoothly on 8 GB RAM without a GPU) **plus** an authentic **Local `ClipsAI` Python Bridge** (`resources/clipsai_worker.py`) and optional **Groq / OpenAI / Gemini** hook boost. |
| **9:16 Clip Studio** | Local video playback, precise trim controls with `±1s` nudges, 4 framing layouts (**Smart 9:16 Crop**, **Split-Screen Gaming/Cam**, **Blurred Cinema Pad**, **Original 16:9**), and burned-in `.ass` captions (**Royal Solid**, **Monochrome Bold**, **Hormozi Gold**, **Clean Minimal**). |
| **Zero-Key & OAuth Social Connectors** | Guided 3-tab connector right inside the app: **(1) Instant Zero-Key** — monitor real YouTube/TikTok views by `@handle` or open the built-in persistent Studio Sign-In window; **(2) Direct OAuth 2.0** — guided inline Google/TikTok/X auto-upload setup encrypted with Windows DPAPI; **(3) 1-Click Postiz Bridge**. |
| **Multi-Account Analytics Monitor** | Real-time tracking of Views, Followers/Subscribers, Likes, Comments, Shares, Engagement Rate, 7D/14D/30D trajectory line charts, Best Posting Hours bar chart, and Top Performing Clips leaderboard. |
| **Built-In Updates Section** | Checks `LONERXONE-ops/clipsforge` GitHub Releases automatically, shows full release notes, downloads updated Windows `.exe` installers in-app with live progress, and installs with 1 click. |

---

## Official Color Palette (Solid)

| Swatch | Name | Hex | Role |
| :---: | :--- | :--- | :--- |
| ![#000000](https://placehold.co/24x24/000000/000000.png) | **Pure Black** | `#000000` / `#0B0C10` | Outer bezel, navigation rail, dark canvas |
| ![#1D4ED8](https://placehold.co/24x24/1D4ED8/1D4ED8.png) | **Royal Dark Blue** | `#172554` / `#1D4ED8` | Primary actions, active selections, featured cards & charts |
| ![#FFFFFF](https://placehold.co/24x24/FFFFFF/FFFFFF.png) | **Crisp White** | `#FFFFFF` | Primary typography, high-contrast buttons & light mode canvas |

---

## Download & Install (Windows x64)

Download directly from the [**Latest GitHub Release**](https://github.com/LONERXONE-ops/clipsforge/releases/latest):

1. **`Cliforge-Setup-2.1.0.exe`** — Standard Windows Installer (recommended for daily use; creates Desktop & Start Menu shortcuts and upgrades cleanly).
2. **`Cliforge-Portable-2.1.0.exe`** — Zero-install Portable App (double-click to run immediately or share easily without installing).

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

# Verify & build shareable Windows installers
npm run typecheck
npm run pack:win
```

### Optional: Authentic Local `ClipsAI` Python Engine (GPU PCs)
```bash
pip install clipsai
pip install whisperx@git+https://github.com/m-bain/whisperx.git
```
Then select **Local ClipsAI Python** inside **Settings**.

---

## Release Automation

Every tagged release (`v*`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), building fresh `Cliforge-Setup-*.exe` and `Cliforge-Portable-*.exe` binaries and publishing them to GitHub Releases so all installed copies receive the update inside the **Updates** tab.

## License

MIT License — see [LICENSE](LICENSE).
