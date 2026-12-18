<div align="center">

<img src="docs/assets/logo-icon.png" alt="Cliforge Logo" width="120" height="120" />

# CLIFORGE

**Automated YouTube Shorts, TikTok & X Clipping Studio for Windows PC**

*Ingest streams & videos with `yt-dlp` → Detect viral moments locally or with `ClipsAI` → Auto-cut & 9:16 reframe with solid burned-in captions → Connect social accounts (Zero-Key Studio, Public Channel Monitor, OAuth, or Postiz) → Schedule posts & monitor real-time analytics.*

[![Latest Release](https://img.shields.io/github/v/release/LONERXONE-ops/clipsforge?color=1D4ED8&label=Latest%20Release&style=for-the-badge)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-000000?style=for-the-badge&logo=windows)](https://github.com/LONERXONE-ops/clipsforge/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/LONERXONE-ops/clipsforge/ci.yml?branch=main&style=for-the-badge&label=CI%20Build)](https://github.com/LONERXONE-ops/clipsforge/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-172554?style=for-the-badge)](LICENSE)

[**Download Latest Windows App (v2.5.0)**](https://github.com/LONERXONE-ops/clipsforge/releases/latest) · [**Changelog**](CHANGELOG.md) · [**OAuth Sharing Relay**](relay/README.md) · [**Contributing**](CONTRIBUTING.md)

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

## Key Features (`v2.5.0`)

| Module | What It Does |
| :--- | :--- |
| **True Pure-Black Solid Design & Bubble Controls** | Deep pure-black workspace (`#000000` canvas, `#08090D` surfaces) paired with **Royal Dark Blue (`#172554` / `#1D4ED8`)** and **Crisp White (`#FFFFFF`)**, tactile **bubble buttons** (`.cf-bubble`), refined pop-up modals with backdrop blur, `<PageHeader />` / `<PanelHeader />` section framing, and all customization consolidated in **Settings**. |
| **Resilient Ingest & Autopilot Watchlist** | 1-click `yt-dlp` & Deno JS runtime installers + automatic Node.js/Deno JS runtime detection (`--js-runtimes`) + bundled `FFmpeg`/`FFprobe`. Two-phase video downloading isolates optional English captions (`en-orig,en`) so YouTube HTTP 429 caption rate limits never abort a video download, paired with plain-English error diagnostics and 1-click Retry. |
| **Dual Viral Clipping Engine + Smart Copy & Draft Thumbnails** | **Fast Local Engine** + **Local `ClipsAI` Python Bridge** + optional **Groq / OpenAI / Gemini** hook boost. Automatically extracts real frame thumbnails for every detected draft clip, writes punchier titles & descriptions, and pulls topic hashtags directly from the source video. |
| **Overhauled Clip Studio, Viral Gauge & Hashtag Bubbles** | Flat SVG **Viral Score Ring Gauge** + 4 sub-score metric cards, 1-click description style presets (`Hook Question`, `Story Teaser`, `Short CTA`), interactive **Hashtag Bubble Editor** with quick-add topic bubbles, single & **multi-select bulk clip deletion** with confirmation pop-ups, and a redesigned **Publish Now / Where to Schedule** modal. |
| **Exact Connector Walkthroughs & Accurate Live Analytics** | Collapsible per-step accordion guides inside the Connect Wizard tailored to **Google Auth Platform (YouTube)**, **TikTok Developer Portal**, **X Developer Portal**, and **Postiz**. Automatically deduplicates upgraded Studio→OAuth accounts, syncs accurate subscribers/followers, total views, video counts, and displays **real uploaded video thumbnails** across Analytics & Scheduler. |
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

1. **`Cliforge-Setup-2.5.0.exe`** — Standard Windows Installer (recommended for daily use; creates Desktop & Start Menu shortcuts and upgrades cleanly).
2. **`Cliforge-Portable-2.5.0.exe`** — Zero-install Portable App (double-click to run immediately or share easily without installing).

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
