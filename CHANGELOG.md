# Changelog

All notable changes to **Cliforge** are documented here. Every tagged release automatically builds and publishes Windows installers to [GitHub Releases](https://github.com/LONERXONE-ops/clipsforge/releases).

## [v2.9.1] - 2026-12-26

### Expired OAuth Session Fix & 1-Click Reconnect
- **Fixed Stale `"OAuth Connected"` / `"Synced just now"` Display on Expired Tokens (`AccountAvatar.tsx`, `database.ts`, `analytics.ts`, `main.ts`):**
  - Previously, when Google expired a Testing-mode refresh token after 7 days (`HTTP 400: Token has been expired or revoked`), Cliforge overwrote `last_synced_at` to `"Synced just now"` and `AccountAvatar` ignored `status === 'expired'`, leaving the card green.
  - `updateAccountProfile()` now preserves the last real sync time when setting `expired`/`error` status, `analytics.ts` marks accounts `expired` on HTTP `401` responses too, and `accounts:refreshProfile` emits an immediate state refresh on failure so the card accurately shows amber **`Session Expired`**.
- **1-Click `Reconnect` Without Re-Pasting Keys (`AccountsHub.tsx`, `App.tsx`, `errors.ts`):**
  - Added a primary **`Reconnect YouTube`** (or TikTok/X) button directly on expired OAuth account cards and a **`Reconnect Now`** button inside the error toast, reusing your already-saved encrypted OAuth keys immediately.
  - Added clear plain-English diagnostics and an inline shortcut to **`Google Auth Platform → Audience → Publish app`** (plus Step 6 in the YouTube OAuth setup guide) explaining how to permanently stop Google's 7-day Testing-mode refresh-token expiry.

## [v2.9.0] - 2026-12-23

### Factual Account Sync, Live MB Download Phases, Overhauled Autopilot & Disk-Synced Cleanup
- **Factual Real-Account Video Sync & History Reconciliation (`analytics.ts`, `database.ts`, `scheduler.ts`, `SchedulerCalendar.tsx`):**
  - YouTube OAuth sync now fetches up to 50 uploads + explicitly verifies every tracked `scheduled_posts.external_post_id` via `videos?part=snippet,statistics,contentDetails,status` (including real `Public` / `Private` / `Unlisted` and `uploadStatus` checks).
  - Prunes deleted/removed videos from `post_performance` automatically after verified live syncs across YouTube, TikTok, and X so deleted or phantom videos never linger in Analytics.
  - Reconciles `scheduled_posts` and parent `clips` factually against your live channel: legacy failed/Studio phantom `"published"` records or deleted videos are flagged honestly as **`Not Found on Channel`** (`status = 'not_found'`) and their parent clip status reverts cleanly back to `rendered`/`detected`.
  - Upgraded **Scheduler & Publishing History** with status filter tabs (`All`, `Queued`, `Published`, `Needs Attention`), `Verified Live` / `Verified (Private)` / `Not Found on Channel` badges, **`Verify with Live Accounts`**, and 1-click **`Clear Unverified`**.
- **Improved Monitoring & Channel Intelligence (`analytics.ts`, `AnalyticsMonitor.tsx`):**
  - Added a unified **Channel Intelligence & Sync Integrity** 4-column card surfacing real 7D/30D upload velocity, avg views/day, top breakout outlier, Private-video warnings (reminding users when YouTube API uploads default to Private), and history reconciliation status.
  - Added live `Private` / `Unlisted` badges directly on rows inside the Uploaded Videos & Outlier Explorer.
- **Live Download Phase Headers, Exact MB Counter & Cancel (`ytdlp.ts`, `pipeline.ts`, `IngestWatchlist.tsx`, `BottomDock.tsx`):**
  - Upgraded `yt-dlp` with machine-parseable `--progress-template` byte/speed/ETA/stream telemetry and process tracking.
  - Displays clear live phase progression (**Finding Video & Formats → Downloading Video → Downloading Audio Track → Merging Video & Audio → Fetching Captions → Detecting Viral Moments → Auto-Rendering Clip X/Y**), exact **`MB / Total MB`**, transfer speed (`MB/s`), ETA, and a **`Cancel`** button in both **Ingest & Watchlist** and the **Bottom Dock**.
- **Overhauled Autopilot Mode & Redesigned Ingest & Watchlist (`scheduler.ts`, `pipeline.ts`, `IngestWatchlist.tsx`):**
  - Fixed silent Autopilot skips caused by hardcoded `minViralScore = 70`: added configurable **`Autopilot Min Viral Score`** (default `65`, editable in Settings & per Watchlist channel) and smart top-clip fallback on Direct Full Autopilot ingests.
  - Upgraded Watchlist poller to run 15s after startup + evaluate per-channel intervals every 60s, skip upcoming premieres/livestreams and already-ingested duplicate URLs, prioritize direct auto-post accounts (`oauth_direct`/`postiz_bridge`), handle due Studio posts calmly (`Awaiting Studio Upload`) without hijacking the screen, retry transient network errors automatically, and trigger post-publish verification syncs.
  - Redesigned **Ingest & Watchlist** into 4 smooth `rounded-2xl` categorized panels: **Direct Video Ingest**, dedicated **Active Downloads & Processing** panel, unified **Autopilot & Channel Watchlist** (with global toggle, `Check All Watchlist`, inline rule editing, and last-checked/last-video/error visibility), and a searchable/filterable **Source Media Library** with disk sizes and clickable **`N Clips → Studio`** shortcuts.
- **Disk-Synced Deletion, Storage Hygiene & Auto-Cleaned Installers (`storage.ts`, `main.ts`, `SettingsPage.tsx`, `updater.ts`, `scripts/clean-old-releases.mjs`):**
  - Deleting a **Source** (cancelling active downloads first) or **Clip** (single or batch) inside Cliforge now automatically deletes its managed files/folder from `Cliforge\sources` and `Cliforge\clips`, guarded by `isPathInsideDir()` so external imported files are never touched.
  - Added **Local Storage & Disk Hygiene** in **Settings → Automation & Storage** showing exact disk usage for Sources, Clips, and Orphaned Leftovers with 1-click **`Clean Orphaned Files`**.
  - Ships `AppUpdaterService.cleanupOldInstallers()` + `scripts/clean-old-releases.mjs` so older setup `.exe` installers are deleted automatically on every release.

## [v2.8.1] - 2026-12-22

### Smooth Rounded Aesthetic Restored, Upgraded 2-Column Clip Studio & Unified Category Cards
- **Restored Smooth Rounded Design App-Wide (`index.css`, `Sidebar`, `TopBar`, `SectionHeader`, `SelectDropdown`, `HashtagEditor`, `FeedbackUI`, and all 8 pages):**
  - Reverted `v2.8.0`'s harsh sharp rectangular corners (`rounded-lg`/`rounded-md`/`rounded`) back to Cliforge's signature smooth modern radii (`rounded-2xl` cards & modals, `rounded-xl` buttons/inputs/controls, smooth pill hashtag bubbles & status badges).
  - Kept the real improvement: **single-card category consolidation** — grouping related items inside ONE smooth `rounded-2xl` card with clean `1px` internal dividers (unified 4-KPI Dashboard bar, unified 5-KPI Analytics bar & expanded video breakdown, unified Channel Watchlist & Source Media Library cards, unified 3-Platform Social Connector card, and unified onboarding/handoff step panels) instead of scattering tiny separate floating boxes everywhere.
- **Upgraded Spacious 2-Column Clip Studio (`ClipStudio.tsx`, `App.tsx`):**
  - Removed the cramped 3-pane "cockpit" layout from `v2.8.0` and restored the breathable **2-column Clip Studio (`xl:grid-cols-12`)** while making it genuinely better:
    - **Sticky Clip Library:** The left Clip Library now sticks smoothly (`xl:sticky xl:top-6`) as you scroll the editor, eliminating the dead black left void.
    - **One Unified Smooth Clip Editor Card:** Consolidated the old 3 stacked cards & nested mini-boxes into ONE clean `rounded-2xl` editor with crisp horizontal section dividers (**Review & Trim** → **9:16 Framing & Captions** → **Post Details, Descriptions & Hashtags**), plus a quick **`Publish`** button at the top alongside `Prev`/`Next` and the full spacious single-row action bar at the bottom.
- **Viewport-Centered Modals Kept (`ModalPortal.tsx`, `index.css`):**
  - Retained **`<ModalPortal />`** across all 7 modals (Publish/Schedule, Manual Cut, Confirm Delete, Connect Account Wizard, Confirm Disconnect, Studio Upload Handoff, and Command Palette) plus `transform: none` at the end of `@keyframes cfPageEnter`, so clicking **Publish Now** or **Schedule** at the bottom of Clip Studio ALWAYS opens dead-center in the viewport without scrolling up.

## [v2.8.0] - 2026-12-22

### Studio Layout, Modal Portals & App-Wide Architectural Redesign
- **Fixed Modals Appearing Off-Screen Above Scroll (`ModalPortal.tsx`, `index.css`):**
  - Root-caused why clicking **Publish Now**, **Schedule**, **+ New Cut**, or **Delete** near the bottom of Clip Studio opened the modal up near the top of the scrolled page: `.animate-cf-page` ended with `transform: translateY(0)` under `animation-fill-mode: both`, trapping `position: fixed` descendants inside the scrolled page instead of the viewport.
  - Built **`<ModalPortal />`** (`ReactDOM.createPortal(..., document.body)` with Escape & backdrop close) and migrated **all 7 modals** across Clip Studio, Social Accounts, Studio Upload Handoff, and Command Palette, plus updated `@keyframes cfPageEnter` to finish with `transform: none`.
- **Pro 3-Pane Locked-Height Clip Studio (`ClipStudio.tsx`, `App.tsx`):**
  - Replaced the 1,800px vertical card stack (which left an empty dead black void under the Clip Library) with a true locked-height 3-pane desktop editor: **Independent Scrollable Library** | **Always-Visible Viewport-Fitted 9:16 Preview & Transport Deck** | **Categorized Tabbed Inspector** (`Post & Metadata`, `Framing & Trim`, `Viral Analysis`) with a **permanent pinned bottom action footer** (`Delete`, `Duplicate` | `Render MP4`, `Schedule`, `Publish Now`) — zero scrolling ever required to publish or render.
- **App-Wide Architectural Geometry & Categorization Upgrade (Zero "Circle Cubes" or Pill Clutter):**
  - Eliminated bloated `rounded-2xl` / `rounded-xl` nested box-in-box cards and `rounded-full` pill buttons/tags across **all 8 sections** (`Dashboard`, `IngestWatchlist`, `ClipStudio`, `SchedulerCalendar`, `AccountsHub`, `AnalyticsMonitor`, `UpdatesPage`, `SettingsPage`, `HashtagEditor`, `Sidebar`, `TopBar`, `SectionHeader`, `FeedbackUI`).
  - Standardized tight desktop radii (`rounded-lg` panels, `rounded-md` inputs & buttons, `rounded` tag chips & badges), unified KPI strips and watchlists/source libraries into crisp hairline `divide-x`/`divide-y` architectural bars, and converted `HashtagEditor` to sharp rectangular tag chips & suggested tags.

## [v2.7.1] - 2026-12-21

### Critical Fixes
- **Fixed False `"JavaScript runtime needed"` Error & Outdated `"Settings → Media Binaries"` Label (`errors.ts`, `ytdlp.ts`):**
  - Previously, when `yt-dlp` timed out or failed with empty stderr, Node's `Command failed: yt-dlp.exe --js-runtimes ...` message falsely tripped the `--js-runtimes` error check even when Node.js was installed and verified—and told users to open `Settings → Media Binaries` (renamed to **Settings → System & Binaries** in `v2.7.0`).
  - Removed the false-positive `--js-runtimes` CLI-flag match, added a dedicated timeout handler and clean YouTube bot/rate-limit diagnostics, updated all Settings navigation hints to **`Settings → System & Binaries`**, and added `--force-ipv4` + `--socket-timeout 20` + `windowsHide: true` to `yt-dlp`.
- **Single-Pass `yt-dlp` Ingest (2× Faster & Half the YouTube Requests) (`ytdlp.ts`, `pipeline.ts`):**
  - Eliminated the redundant 45-second `probeUrl()` pre-pass that caused cold-start timeouts and doubled YouTube requests. Video metadata (`title`, `channel`, `duration`, `thumbnail`) and the MP4 download now run in **one single `yt-dlp` process** using `--no-simulate --print before_dl:...` + `--write-info-json` + local `ffprobe` duration fallback.
- **Fixed `yt-dlp` Endless `"Update"` Loop (`binaries.ts`, `main.ts`, `preload.ts`, `SettingsPage.tsx`, `App.tsx`):**
  - Added a fast ~1s IPv4 `HEAD` check against GitHub Releases (`checkLatestYtDlpVersion` / `binaries:checkYtDlpUpdate`) and a download mutex so `yt-dlp` never re-downloads 22+ MB when you are already on the latest version (e.g., `2026.12.12`).
  - Replaced the misleading always-blue `Update yt-dlp` button with accurate states: **`yt-dlp Up to Date`** / **`Check Update`** when current, and **`Update yt-dlp → <version>`** only when a newer release actually exists.

## [v2.7.0] - 2026-12-21

### Critical Fixes
- **Portal-Rendered `<SelectDropdown />` — Zero Clipping Behind Cards (`SelectDropdown.tsx`):** Rebuilt `<SelectDropdown>` to render its menu via `ReactDOM.createPortal(..., document.body)` with `position: fixed`, `zIndex: 9999`, automatic upward flipping near viewport edges, viewport-width clamping, and live scroll/resize repositioning so no parent `overflow-hidden` card or modal can ever clip or bury a dropdown again.
- **Root-Cause Fix for `yt-dlp` Stuck on "Action Needed" / "Setup needed" (`binaries.ts`, `main.ts`, `preload.ts`, `updater.ts`):**
  - Fixed Windows PyInstaller cold-start probe timeouts (where `yt-dlp.exe --version` took ~20s on first run and got killed by the old 5s timeout): raised probe timeout to `30s` with `windowsHide: true` and added persistent version caching (`yt-dlp.meta.json`, keyed by path + file size + `mtimeMs`) so subsequent checks resolve in `< 2ms`.
  - Fixed 0-byte stalled GitHub CDN downloads over broken IPv6 routes by upgrading the binary downloader (`downloadFileWithRetry`) and app updater (`streamDownload`) to prefer IPv4 (`family: 4`) with 3 retry attempts, a 30s rolling inactivity timeout, automatic cleanup of stale 0-byte `.download`/`.part` files, and live `binary_download` `%`/MB progress events.
  - Added automatic WinGet, Scoop, and Chocolatey install detection, structured `BinaryDiagnostic[]` problem reporting, plus **`Locate yt-dlp.exe`** manual import (`binaries:locateYtDlp`) and **`Open Bin Folder`** (`binaries:openBinFolder`).

### Settings Categorization & Clearer Engine Indicators
- **Categorized Settings Panel (`SettingsPage.tsx`):**
  - Replaced floating pill tabs with crisp horizontal underline tabs: **Appearance**, **Clipping & AI**, **Automation & Storage**, and **System & Binaries** (with live issue-count badge).
  - Made header controls context-aware: removed the misleading **`Save Changes`** button from **System & Binaries** (now shows **`Re-Scan`** and **`Install / Update yt-dlp`**) and **Appearance** (applies live with `"Changes apply immediately"`), keeping **`Save Changes`** strictly on form-based customization tabs (**Clipping & AI** and **Automation & Storage**).
  - Replaced the unbalanced 7-card binary grid with structured divided rows split cleanly into **Core Pipeline Tools (Required)** and **Optional AI & GPU Acceleration**, paired with an actionable **Issues Detected** diagnostic card, live download progress bar, inline error recovery banner, and per-row **`Locate .exe`** / **`Install`** / **`Update`** buttons.
- **Actionable Engine Status (`Sidebar.tsx`, `BottomDock.tsx`, `App.tsx`):** Sidebar and Bottom Dock now display exact engine status (`yt-dlp missing`, `JS runtime needed`, `Installing 48%`, or `Engine ready`) and click straight into **Settings → System & Binaries**.

### Desktop UI Geometry Refinement (Reduced Pill / Bubble Overuse)
- **Unified Segmented Controls & Rectangular Buttons (`index.css`, `AnalyticsMonitor.tsx`, `ClipStudio.tsx`, `AccountsHub.tsx`, `SchedulerCalendar.tsx`, `IngestWatchlist.tsx`, `UpdatesPage.tsx`):**
  - Replaced pervasive pill-shaped `.cf-bubble` action buttons, trim steppers, modal buttons, and rounded-full search fields with crisp desktop `rounded-lg` buttons (`.cf-btn-*`, `.cf-btn-danger`) and unified `.cf-seg-track` segmented tracks across Analytics, Clip Studio, Social Accounts, Scheduler, Ingest, and Updates.
  - Reserved pill chips strictly for interactive hashtags (`HashtagEditor`) and compact inline status/outlier badges.

## [v2.6.0] - 2026-12-21

### Analytics Monitor Overhaul
- **Redesigned Analytics Monitor (`AnalyticsMonitor.tsx`, `analytics.ts`, `database.ts`, `ytdlp.ts`):**
  - Added `content_type` (`short` / `video` / `post`) and `duration_sec` tracking across YouTube OAuth (`contentDetails` ISO duration), TikTok OAuth, and public channel scrapes.
  - **Smart Day-1 Hero Chart:** Segmented **`[By Upload | Views Trend | Followers]`** chart switcher that auto-defaults to **`By Upload`** when fewer than 2 days of snapshots exist (so brand-new accounts immediately see a clean comparison bar chart instead of a single floating dot).
  - **Timing & Format Intelligence Card:** Tabbed **`[Best Days | Best Hours | Shorts vs Video]`** covering all 24 hours in 6 contiguous 4-hour blocks (zero dropped uploads), auto-defaulting to `Best Days` when public scrapes lack exact hourly timestamps, and comparing Shorts vs Long-Form counts, views, avg views, and engagement.
  - **Interactive Video & Outlier Explorer:** Search, Format filter pills (`All` / `Shorts` / `Long-form`), sortable columns (`Views`, `Likes`, `Comments`, `Eng %`, `Date`), subtle relative view bars, real **`× avg` Outlier badges** computed against median views, expandable inline row metrics (exact counts, daily velocity, like-to-view ratio), **1-click `Clip`** on YouTube videos, per-account refresh buttons, and **Export CSV**.
  - Fixed multi-account daily `timeSeries` aggregation (summing per-account latest values instead of `Math.max`), views-weighted engagement rate, positive/negative/Day-1 delta badge tones, cancellation-safe overview queries, and removed the 12-post display cap (now up to 100 tracked posts).

### Collapsible Side Dock Redesign & Spring Animation
- **Fluid Single-Axis Side Dock (`Sidebar.tsx`, `index.css`):**
  - Unified DOM architecture on a constant `w-11` (`44px`) icon axis (`68px` rail ↔ `236px` expanded) so icons never shift 1px horizontally or vertically during animation.
  - Smooth `280ms` cubic-bezier spring width expansion, staged label/badge opacity+slide choreography, constant-height `h-6` section headers crossfading text ↔ centered divider, unified Royal Dark Blue active rail treatment, a single anchored right-edge seam chevron handle (plus **`Ctrl+B`**), fixed non-clipping rail tooltips with shortcut keycaps, inline `Ctrl+K` trigger, and a compact live engine status row.

### Pro Creator Features
- **Custom Manual Clip Creation (`+ New Cut`) & Playhead Markers:** Create manual clips from any downloaded/imported source video with live `<video>` scrubber, `Mark IN (I)` / `Mark OUT (O)`, and `+15s/+30s/+45s/+60s` presets (`clips:createManual`), slicing matching captions automatically.
- **Duplicate A/B Variants, Cover Frame Capture, Save MP4 Copy & Render Selected:** Duplicate any clip to test alternate hooks/framing (`clips:duplicate`), grab any video frame as cover thumbnail (`clips:captureThumb`), save standalone MP4 copies (`clips:exportCopy`), and batch-render checked clips (`Render Selected (N)`).
- **Global Command Palette (`Ctrl+K`) & Studio Keyboard Shortcuts:** Fuzzy-search pages, clips, sources, accounts, and quick actions (`Ctrl+K`), global `Ctrl+B` / `Ctrl+L` / `Ctrl+1..8`, Clip Studio shortcuts (`Space`, `←/→`, `↑/↓`, `I/O`, `Ctrl+Enter`), and direct clip deep-linking from Dashboard.

### Deep Bug Audit & Stability Fixes
- **Critical P0 Fixes:** Stopped `source_update` from spawning `binaries.status()` on every download progress tick (and throttled progress DB/IPC writes); added single-instance lock (`app.requestSingleInstanceLock()`) with tray restore; fixed `cliforge-media://` caching (`Cache-Control: no-store`), range validation (`416`), and cache-busted re-rendered previews/thumbs; fixed FFmpeg `smart_vertical` portrait/narrow source crashes, filter path apostrophe escaping, and temp `.ass` cleanup in `finally`; fixed `upsertAccount` metadata wipe; scoped `oauthRelayUrl` strictly to TikTok; fixed TikTok >10 MB chunked upload math per API v2 spec.
- **High & Medium Fixes:** Added SQLite startup crash recovery for interrupted downloads/renders/publishes and Windows `EBUSY` safe `flushNow()`; debounced Clip Studio title/caption/pan edits to prevent dropped keystrokes & caret jumps; fixed **Crisp White** light-mode contrast across Analytics, Accounts, Clip Studio, and Studio Upload Modal; separated TikTok OAuth `draft_inbox` from Studio `awaiting_upload` in Scheduler; hardened X video polling & token refresh expiry states; cascaded `deleteSource` / `deleteAccount` / `deleteScheduledPost` cleanly; verified update & binary download byte integrity + safe Windows stream cleanup; lifted update download state across tabs; fixed short-video `safeDuration`, `AccountAvatar` error reset, `profileFetcher` compact counts & `\uXXXX` TikTok avatars, watchlist `lastVideoId` ordering, and strict `00:00–23:59` schedule slot validation.

## [v2.5.0] - 2026-12-18

### Upgraded & Fixed
- **Exact Collapsible Connector Setup Guides (`AccountsHub.tsx`):** Rewrote the Connect Wizard with per-step expandable accordion dropdowns matching the exact real-world UI for **YouTube (Google Auth Platform → Get Started → External → Audience Test Users → Web Client + Private upload note)**, **TikTok (Login Kit + Content Posting API + Vercel HTTPS Relay + Drafts Inbox note)**, **X (OAuth 2.0 PKCE User Authentication Settings + Website URL + API tier note)**, and **Postiz**.
- **Accurate Live Analytics, Automatic Account Deduplication & Real Uploaded Video Thumbnails:**
  - Automatically upgrades/merges duplicate Studio + OAuth cards pointing to the same YouTube channel (`deduplicateAccounts`) so subscribers and views are never double-counted.
  - Immediately runs a full analytics sync after OAuth sign-in, pulling up to 30 recent YouTube uploads (and TikTok videos) with **real uploaded video thumbnails (`thumbnail_url`)**, clickable video URLs (`post_url`), accurate subscriber/follower counts, real-time views (`Math.max(channelViews, recentViews)`), likes, comments, and engagement rate.
  - Upgraded **Analytics Monitor** (`AnalyticsMonitor.tsx`) with per-account 4-metric cards, bubble filter controls, visible chart data points, and real uploaded video thumbnails in the Top Performing Videos table.
- **True Pure-Black Aesthetic, Bubble Buttons, Connected Accounts Placeholder & Pop-Up Polish:**
  - Deepened dark mode (`src/index.css`) to genuine pure black (`#000000` canvas, `#08090D` cards, `#0F1219` elevated wells) with crisp tactile **bubble buttons** (`.cf-bubble` / `.cf-bubble-active` / `.cf-bubble-contrast` / `.cf-bubble-danger`), smoother spring-eased modal/pop-up animations (`.cf-modal-backdrop`), Escape/backdrop close support, and a redesigned **Connected Accounts** roster + empty/add-channel placeholders.
- **Overhauled Clip Studio Review, Smart Descriptions, Interactive Hashtag Bubbles & Bulk Clip Deletion:**
  - Automatically extracts real JPEG frame thumbnails for every newly detected draft clip (`pipeline.ts`) and renders real clip thumbnails in **Clip Library**, **Library Grid**, and **Scheduler & Queue**.
  - Redesigned **Viral Moment Review** with a crisp flat SVG **Viral Score Ring Gauge**, viral tier badge, and 4 detailed sub-score metric cards.
  - Upgraded auto-generated titles, descriptions, and topic hashtags (`clipDetector.ts`), added 1-click **Description Quick Style** bubble presets (`Hook Question`, `Story Teaser`, `Short CTA`), and built an interactive **Hashtag Bubble Editor** (`HashtagEditor.tsx`) with removable chips and 1-click suggested topic & viral tag bubbles.
  - Added quick single-clip delete icons AND multi-select **Bulk Delete (`clips:deleteBatch`)** with a clean pure-black confirmation pop-up so you can discard unwanted clips effortlessly.

## [v2.4.0] - 2026-12-18

### Fixed & Upgraded
- **Fixed Studio Sign-In Publishing Confusion & False "Published" Status:**
  - Previously, clicking Publish on a Studio Sign-In account opened `studio.youtube.com` externally, marked the clip as `published`, and showed `"Publish action completed"` even though YouTube hadn't received the file yet.
  - Now, Studio accounts open the **direct YouTube Studio Upload Dialog (`studio.youtube.com/channel/UC.../videos/upload?d=ud`)** inside Cliforge's already signed-in Studio window, highlight the rendered MP4 in Explorer, copy the Title/Description/Hashtags to clipboard, mark status honestly as **`Awaiting Studio Upload`**, and open a **Guided Studio Upload Handoff Modal** (`StudioUploadModal.tsx`) with 1-click Copy buttons, Reveal MP4, and **Mark as Published**.
  - Direct OAuth (100% Free YouTube Data API v3) and Postiz accounts continue uploading directly in the background and only mark **`Published`** once the platform returns a real live post URL.
- **Redesigned Clip Studio, Review & Editor (`ClipStudio.tsx`):**
  - Eliminated vertical preview/button clipping on laptop displays with a spacious, natural multi-panel layout: framed **Clip Library**, **Clip Review & Preview** (with 4-axis Viral Score breakdown bars, visual source timeline range bar, timecode strip, and precision `-1s/+1s` trim steppers), **9:16 Framing & Burned-In Captions**, and **Post Details & Transcript** (with 100-char YouTube title counter).
  - Upgraded publishing controls with dedicated **Schedule** and **Publish Now** buttons and a redesigned **Publish & Schedule Modal** featuring explicit **1. Where to Publish**, **2. Action Mode (`Publish Now` that actually publishes immediately vs `Schedule for Later`)**, an expanded **Where & When to Schedule** panel showing daily peak slots & custom datetime picker, **3. Visibility**, and an inline **Render 9:16 MP4 Now** gate if the clip isn't rendered yet.
- **Consolidated All Customization Controls Into Settings:** Removed the floating `Layout` popover from `TopBar.tsx` and moved default clip framing & caption preferences directly into **Settings → Appearance & Layout** so all appearance and workspace customization lives cleanly in one place.
- **Upgraded Section Headers & Postiz/OAuth Clarity:** Introduced reusable `<PageHeader />` and `<PanelHeader />` components across every workspace page, clarified Postiz Cloud subscription vs Free Direct YouTube OAuth in Social Accounts, and auto-refreshed the Bottom Dock `yt-dlp` status indicator after downloads.

## [v2.3.0] - 2026-12-18

### Fixed & Upgraded
- **Fixed `yt-dlp` YouTube Subtitle HTTP 429 Crash:** Separated video downloading (Phase 1) from optional English subtitle fetching (Phase 2) and narrowed caption requests from `en.*,en` (which requested dozens of auto-translated tracks and triggered YouTube HTTP 429 blocks) to `en-orig,en` with non-fatal fallback — so videos ALWAYS download cleanly and proceed via local audio-energy viral detection even if YouTube rate-limits captions.
- **Fixed `yt-dlp` Missing JavaScript Runtime Warning:** Added automatic JavaScript runtime detection (`Deno`, `Node.js`, `Bun`) in `BinaryManager`, automatically passing `--js-runtimes <runtime>:<path>` and `--ffmpeg-location` to all `yt-dlp` operations, plus a **JS Runtime** status card and 1-click **Install Deno Runtime** installer in **Settings → Media Binaries** for PCs without Node.js.
- **Real YouTube Channel Profile Pictures (PFPs), Names, Handles & Live Stats:** Added `profileFetcher.ts` and upgraded both **Instant Channel Link** and **Built-In Studio Sign-In** to cleanly strip pasted share URLs / `?si=` parameters and automatically fetch the real channel display name, high-res channel profile picture (`avatarUrl`), canonical `@handle`, subscriber count, and channel view count.
- **Locked-In Connected Account Labeling & Auto-Repair:**
  - Added `<AccountAvatar />` showing real channel PFPs with corner platform badges across **Social Accounts**, **Studio Overview**, **Analytics Monitor**, **Ingest Watchlist**, and **Clip Studio**.
  - Replaced cryptic `studio session` pills with clear verified status badges (`Studio Signed In`, `Channel Verified`, `OAuth Connected`, `Postiz Connected`), plain-English capability summaries, last-synced timestamps, and a 1-click **Refresh Profile & PFP** button per account.
  - Added live YouTube Studio sign-in URL verification (`studio.youtube.com/channel/UC...`) so Cliforge automatically confirms and hydrates the exact signed-in channel.
  - Added automatic startup repair (`repairAndHydrateAccounts`) that fixes previously saved URL-mangled handles (e.g. `@https://youtube.com/@...`) and fills in real channel PFPs & names automatically on launch.
- **Plain-English Error Diagnostics & 1-Click Retry:** Upgraded `src/utils/errors.ts` (`parseStructuredError`) and added `<StructuredErrorBox />` across **Source Media Library**, **Engine Activity**, and **Scheduler** so users see a clear explanation, a suggested fix, a 1-click **Retry Download** button, and an expandable **Technical details** log instead of raw stderr walls.

## [v2.2.0] - 2026-12-18

### Fixed & Upgraded
- **Real Windows Taskbar & `.exe` Icon Fixed:** Replaced the default Electron atom taskbar icon by bundling a 6-size `icon.ico` (`256px` down to `16px`), configuring `app.setAppUserModelId('com.cliforge.desktop')`, loading `icon.ico` directly into `BrowserWindow` & `Tray`, and patching `Cliforge.exe`'s PE icon & metadata via an `rcedit` `afterPack` hook (`scripts/after-pack.cjs`).
- **Crisp In-App Logo (`BrandMark`):** Eliminated double-rounded corner clipping by rendering the transparent pure-white `clip` mark inside a razor-sharp CSS solid Royal Dark Blue container (`BrandMark.tsx`) and generating a clean borderless squircle `icon.png`.
- **Multi-Clip Studio Library & Quick Switcher:** Added **Import Clips to Library** (multi-file video picker), **Library Filter Tabs** (`All`, `Ready / Done`, `Drafts`, `Scheduled & Posted`), **Search**, **Studio Split vs Library Grid View**, **Batch Render Drafts**, and **Prev / Next Clip** switcher controls.
- **Redesigned Bottom Status Dock:** Replaced cluttered colored pills with a calm, structured studio bar featuring live status/progress on the left, subtle monochrome diagnostics in the center, and clip/queue counters + compact Autopilot switch on the right.
- **Demo Accounts Completely Removed:** Purged all demo account UI buttons and backend seeders, and automatically cleaned up existing `demo_sandbox` rows from local SQLite on upgrade.
- **Enhanced Social Connectors + Step-by-Step Dropdown Guides:** Added collapsible instruction dropdowns on the Social Accounts page and inside every platform's Connect Modal tab (`Instant No-Keys`, `OAuth Auto-Post`, `Postiz Bridge`) tailored specifically to YouTube Shorts, TikTok, and X.

## [v2.1.0] - 2026-12-17

### UI Craft & UX Overhaul
- **Custom Solid Dropdowns & Toggle Switches:** Replaced every native browser `<select>` menu and bare checkbox across the app with custom keyboard-accessible `<SelectDropdown />` popovers (with option descriptions, auto viewport flip, and rotating chevrons) and smooth sliding `<ToggleSwitch />` controls.
- **Generous Spacing & De-Clustered Layout:** Standardized workspace framing (`.cf-page-wrap` with responsive comfortable/compact spacing tokens), aligned `w-10 h-10` icon containers, and consistent top-right `<StatusBadge />` indicators with tabular numbers across every tab.
- **Stable Placeholders:** Redesigned `EmptyPlaceholder` with fixed minimum heights (zero layout shift) and spacious 3-column numbered step guides.
- **Persistent Subtle Motion:** Added continuous live-pulse status dots, animated striped active progress bars, staggered card entrances, and smooth dropdown/modal transitions (all honoring Reduced Motion).
- **Sectioned Settings & Clearer Updates:** Organized Settings into 4 focused tabs (`Appearance & Layout`, `Clipping Engine`, `Media Binaries`, `Automation & Storage`) and added clear explanations distinguishing **Windows Setup Installer (`Cliforge-Setup-*.exe`)** from **Portable App (`Cliforge-Portable-*.exe`)** inside the Updates view.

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
