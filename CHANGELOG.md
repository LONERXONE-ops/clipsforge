# Changelog

All notable changes to **Cliforge** are documented here. Every tagged release automatically builds and publishes Windows installers to [GitHub Releases](https://github.com/LONERXONE-ops/clipsforge/releases).

## [v1.1.0] - 2026-12-17

### Added
- **In-App Updates Section & Auto-Updater:** Connected directly to `LONERXONE-ops/clipsforge` GitHub Releases with startup update checks, live sidebar notification badge, full release notes viewer, in-app `.exe` downloader with progress bar, and 1-click **Install & Restart**.
- **Official Brand Identity & Uploaded Logo:** Added custom Cliforge `clip` mark (`logo-icon.png`, `logo-mark.png`, and multi-res Windows `icon.ico`) across the desktop app, installer, taskbar, and system tray.
- **Official Color Palette Rebrand:** Rebuilt the entire studio theme around **Black Pearl (`#04141E`)**, **Turquoise Sea (`#64DBE8`)**, and **Flush Orange (`#FF6D04`)** — including the new default **Forge Signature** animated burned-in caption preset.
- **Public Repository Automation:** Added GitHub Actions CI (`ci.yml`), automated Windows Release Builder (`release.yml`), `LICENSE`, `CONTRIBUTING.md`, and persistent workspace rule (`AGENTS.md` + `.agents/rules/push-release-readme.md`) to keep `README.md`, `CHANGELOG.md`, and GitHub Releases synced on every build.

## [v1.0.0] - 2026-12-17

### Added
- **Core Automated Clipping Pipeline:** `yt-dlp` video/stream ingestion & automated Channel Watchlists, dual viral detection (**Fast Local Engine** with FFmpeg `ebur128` audio peaks + authentic **ClipsAI Python Bridge** + optional Groq/OpenAI/Gemini boost).
- **FFmpeg 9:16 Studio Renderer:** Smart 9:16 vertical crop with horizontal pan, Split-Screen Gaming/Cam layout, Blurred Cinema Pad, Original 16:9 export, and word-highlighted `.ass` captions.
- **Built-in Social Connectors & Auto-Scheduler:** 1-click Postiz Bridge + direct native OAuth 2.0 publishers for **YouTube Shorts**, **TikTok (`FILE_UPLOAD`)**, and **X (API v2 chunked media)** with Windows DPAPI token encryption and optional Vercel HTTPS OAuth relay (`relay/`).
- **Multi-Account Analytics Monitor:** Cross-platform views, followers, engagement rate, 7D/14D/30D trajectory charts, Best Posting Hours chart, Top Performing Clips leaderboard, and Sandbox Demo mode.
