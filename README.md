<div align="center">

<img src="docs/assets/logo-icon.png" alt="Cliforge Logo" width="120" height="120" />

# CLIFORGE

**Automated YouTube Shorts, TikTok & X Clipping Studio for Windows PC**

*Ingest streams & videos with `yt-dlp` → Detect viral moments locally or with `ClipsAI` → Auto-cut & 9:16 reframe with solid burned-in captions → Connect social accounts (Zero-Key Studio, Public Channel Monitor, OAuth, or Postiz) → Schedule posts & monitor real-time analytics.*

[![Latest Release](https://img.shields.io/github/v/release/LONERXONE-ops/clipsforge?color=1D4ED8&label=Latest%20Release&style=for-the-badge)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-000000?style=for-the-badge&logo=windows)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/LONERXONE-ops/clipsforge/ci.yml?branch=main&style=for-the-badge&label=CI%20Build)](https://github.com/LONERXONE-ops/clipsforge/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-172554?style=for-the-badge)](LICENSE)

[**Download Latest Windows App (v2.6.0)**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) · [**Changelog**](CHANGELOG.md) · [**OAuth Sharing Relay**](relay/README.md) · [**Contributing**](CONTRIBUTING.md)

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

## Key Features (`v2.6.0`)

| Module | What It Does |
| :--- | :--- |
| **True Pure-Black Solid Design & Fluid Collapsible Side Dock** | Deep pure-black workspace (`#000000` canvas, `#08090D` surfaces) paired with **Royal Dark Blue (`#172554` / `#1D4ED8`)** and **Crisp White (`#FFFFFF`)** — plus full **Crisp White** light-mode contrast. The side dock uses a fixed `44px` icon axis (`68px` rail ↔ `236px` expanded) with smooth cubic-bezier spring width/label animations, an anchored right-edge seam chevron handle (`Ctrl+B`), non-clipping rail tooltips with shortcut keycaps, and a live engine status pill. |
| **Redesigned Analytics Monitor & Outlier Explorer** | Smart Day-1 **`By Upload`** hero bar chart alongside multi-day **`Views Trend`** and **`Followers`** trajectories, tabbed **`Best Days` / `24h Time Blocks` / `Shorts vs Long-Form`** intelligence card, accurate multi-account summing & views-weighted engagement rate, **Outlier detection (`× avg`)**, clickable row expansion with daily velocity, **1-click `Clip`** on YouTube videos, and **Export CSV**. |
| **Pro Clip Studio: Manual Cuts, Playhead Markers & A/B Variants** | Create custom clips manually (**`+ New Cut`** with live video scrubber, `Mark IN (I)` / `Mark OUT (O)`, and `+15s/+30s/+45s/+60s` presets), capture any frame as cover thumbnail, **Duplicate** A/B variants, **Save MP4 Copy**, **Render Selected (N)** in batch, and edit faster with Studio hotkeys (`Space`, `←/→`, `↑/↓`, `I/O`, `Ctrl+Enter`) and debounced zero-jitter inputs. |
| **Global Command Palette (`Ctrl+K`) & Creator Shortcuts** | Instant pure-black fuzzy-search palette jumping straight to any clip, page, source, account, or quick action (`Ctrl+K`, `Ctrl+B`, `Ctrl+L`, `Ctrl+1..8`), plus direct clip deep-linking from Dashboard. |
| **Resilient Ingest & Autopilot Watchlist** | 1-click `yt-dlp` & Deno JS runtime installers + automatic JS runtime detection (`--js-runtimes`) + bundled `FFmpeg`/`FFprobe`. Two-phase downloading isolates captions (`en-orig,en`) from video downloads, with startup crash recovery, throttled progress updates, plain-English error diagnostics, and 1-click Retry. |
| **Hardened Social Connectors & Publishing** | Collapsible step-by-step setup guides for **YouTube (Google Auth Platform)**, **TikTok (HTTPS Relay + compliant API v2 chunking)**, **X (OAuth 2.0 PKCE + safe video polling)**, and **Postiz**. Scopes HTTPS relay strictly to TikTok, preserves OAuth metadata, enforces single-instance lock, and separates TikTok Drafts Inbox from Studio upload handoffs. |
| **Built-In Updates Section** | Checks `LONERXONE-ops/clipsforge` GitHub Releases automatically, preserves download progress across tab switches, verifies full download integrity, and installs updated Windows `.exe` builds in 1 click. |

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

1. **`Cliforge-Setup-2.6.0.exe`** — Standard Windows Installer (recommended for daily use; creates Desktop & Start Menu shortcuts and upgrades cleanly).
2. **`Cliforge-Portable-2.6.0.exe`** — Zero-install Portable App (double-click to run immediately or share easily without installing).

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
