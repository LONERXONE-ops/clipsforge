# Changelog

All notable changes to **Cliforge** are documented here. Every tagged release automatically builds and publishes Windows installers to [GitHub Releases](https://github.com/LONERXONE-ops/clipsforge/releases).

## [v2.0.0] - 2026-12-17

### Redesigned & Improved
- **Solid Architectural Color System (Zero Glows / Zero Gradients):** Completely replaced the previous color palette with crisp solid **Pure Black (`#000000` / `#0B0C10`)**, **Royal Dark Blue (`#172554` / `#1D4ED8`)**, and **Pure White (`#FFFFFF`)** — plus a 1-click **Crisp White Light Canvas** mode paired with the black outer navigation rail.
- **Navigation, Shell & Layout Controls Redesign:** New pure-black outer bezel with collapsible **Slim Icon Rail ↔ Expanded Sidebar**, inset rounded workspace canvas, **Layout Controls** popover (theme, sidebar mode, compact/comfortable density, bottom dock toggle, reduced motion), and a persistent bottom pipeline status dock.
- **Zero-Key Social Account Connection & Guided Modal:** Fixed the raw Electron IPC error when connecting YouTube/TikTok/X without developer keys. Clicking Connect now opens a clean 3-tab modal offering:
  1. **Instant (No Keys):** Link any YouTube/TikTok/X handle to immediately sync real public channel views via `yt-dlp`, or open the built-in persistent **In-App Studio Sign-In** window for YouTube Studio / TikTok Studio / X.
  2. **OAuth Auto-Post:** Guided inline setup with direct developer portal links, 1-click Redirect URI copy, and inline Client ID/Secret entry.
  3. **Postiz 1-Click Bridge:** Paste a single Postiz API key for hands-free cross-posting.
- **Upgraded Solid Logo & Clean Legacy Removal:** Regenerated the uploaded `clip` mark into solid Royal Dark Blue + Pure White app icons (`icon.png` + multi-size `icon.ico`, `logo-white.png`, `logo-black.png`) and removed all legacy icon/palette files.
- **Error Handling, Empty States, Animations & Bug Fixes:** Added `cleanErrorMessage` to strip raw IPC wrappers, structured flat toast cards & inline error banners, guided empty-state placeholders across every tab, smooth micro-animations with Reduced Motion support, debounced safe trim inputs with ±1s nudge controls in Clip Studio, and explicit Settings validation.

## [v1.1.0] - 2026-12-17

### Added
- Built-in **Updates** section & GitHub Releases auto-updater (`LONERXONE-ops/clipsforge`).
- Automated GitHub Actions CI (`ci.yml`) and Windows Release builder (`release.yml`).

## [v1.0.0] - 2026-12-17

### Added
- Initial Windows PC clipping platform combining `yt-dlp`, Fast Local + `ClipsAI` Python Bridge viral clipping, FFmpeg 9:16 reframing + `.ass` captions, built-in Social Connectors, Scheduler, and Multi-Account Analytics Monitor.
