<div align="center">

<img src="docs/assets/logo-icon.png" alt="Cliforge Logo" width="120" height="120" />

# CLIFORGE

**Automated YouTube Shorts, TikTok & X Clipping Studio for Windows PC**

*Ingest streams & videos with `yt-dlp` → Detect viral moments locally or with `ClipsAI` → Auto-cut & 9:16 reframe with solid burned-in captions → Connect social accounts (Zero-Key Studio, Public Channel Monitor, OAuth, or Postiz) → Schedule posts & monitor real-time analytics.*

[![Latest Release](https://img.shields.io/github/v/release/LONERXONE-ops/clipsforge?color=1D4ED8&label=Latest%20Release&style=for-the-badge)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-000000?style=for-the-badge&logo=windows)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/LONERXONE-ops/clipsforge/ci.yml?branch=main&style=for-the-badge&label=CI%20Build)](https://github.com/LONERXONE-ops/clipsforge/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-172554?style=for-the-badge)](LICENSE)

[**Download Latest Windows App (v2.9.0)**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) · [**Changelog**](CHANGELOG.md) · [**OAuth Sharing Relay**](relay/README.md) · [**Contributing**](CONTRIBUTING.md)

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

## Key Features (`v2.9.0`)

| Module | What It Does |
| :--- | :--- |
| **Factual Live Account Sync & History Reconciliation** | Verifies every published record directly against your live **YouTube**, **TikTok**, and **X** uploads (up to 50 YouTube videos + explicit ID verification including real `Public` / `Private` / `Unlisted` status). Automatically prunes deleted videos from Analytics, flags legacy failed/phantom publishes as **`Not Found on Channel`** (reverting clip status cleanly), and adds **`Verify with Live Accounts`** + **`Clear Unverified`** controls in Scheduler. |
| **Live Download Phases, Exact MB Counter & Cancel** | Upgraded `yt-dlp` streaming telemetry shows real-time phase headers (**Finding Video → Downloading Video → Downloading Audio → Merging Streams → Fetching Captions → Detecting Viral Moments → Auto-Rendering Clips**), exact **`MB / Total MB`** counter, transfer speed (`MB/s`), ETA, and 1-click **`Cancel`** across both **Ingest & Watchlist** and the **Bottom Dock**. |
| **Overhauled Autopilot & Redesigned Ingest Workspace** | Unified **Direct Ingest**, **Active Downloads**, **Autopilot & Channel Watchlist** (with global ON/OFF, **`Check All Watchlist`**, inline rule editing, livestream/duplicate skipping, configurable **`Autopilot Min Viral Score`**, prioritized OAuth/Postiz targeting, transient retry backoff, and calm Studio due-handoffs), and a filterable **Source Media Library** with disk sizes and clickable **`N Clips → Studio`** shortcuts. |
| **Disk-Synced Deletion & Storage Hygiene** | Deleting a **Source** or **Clip** (single or batch) inside Cliforge automatically removes its managed files/folders from `Cliforge\sources` and `Cliforge\clips` (never touching external imported videos). Includes live disk usage & 1-click **`Clean Orphaned Files`** in **Settings → Automation & Storage**, plus automatic cleanup of old update `.exe` installers. |
| **Upgraded Analytics Monitor & Channel Intelligence** | Adds a unified **Channel Intelligence & Sync Integrity** strip (7D/30D upload cadence, avg views/day velocity, top breakout outlier, Private-video warnings, and sync verification status) alongside live `Private`/`Unlisted` badges, Day-1 `By Upload` charts, `Best Days / 24h Blocks / Shorts vs Long-Form`, 1-click `Clip`, and `Export CSV`. |
| **Upgraded 2-Column Clip Studio & Viewport-Centered Modals** | Breathable 2-column Clip Studio with sticky left Clip Library, ONE cohesive smooth `rounded-2xl` Editor card, manual cuts (`+ New Cut`), A/B variants, custom cover frames, and `<ModalPortal>` so all pop-ups open dead-center in view. |
| **Reliable `yt-dlp` Engine, Instant Cached Probing & Diagnostics** | Solves Windows cold-start timeouts (`30s` probe + metadata caching in `yt-dlp.meta.json`), forces IPv4-preferred resilient downloads with retry + live `%`/MB progress, auto-cleans stale `.download` files, detects WinGet/Scoop/Chocolatey installs, supports manual **`Locate yt-dlp.exe`** import, and surfaces actionable per-tool diagnostics & 1-click fixes in **Settings → System & Binaries**. |
| **Categorized Settings Workspace** | Clean horizontal underline tabs (**Appearance**, **Clipping & AI**, **Automation & Storage**, **System & Binaries**) with context-aware header controls and live storage telemetry. |
| **Global Command Palette (`Ctrl+K`) & Built-In Auto-Updates** | Instant pure-black fuzzy-search palette (`Ctrl+K`, `Ctrl+B`, `Ctrl+L`, `Ctrl+1..8`), hardened Social Connectors, and GitHub Releases auto-updater that automatically cleans up previous setup `.exe` files after updating. |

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

1. **`Cliforge-Setup-2.9.0.exe`** — Standard Windows Installer (recommended for daily use; creates Desktop & Start Menu shortcuts and upgrades cleanly).
2. **`Cliforge-Portable-2.9.0.exe`** — Zero-install Portable App (double-click to run immediately or share easily without installing).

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
