---
description: Mandatory Cliforge build, README sync, GitHub push, and Release rule for every build.
---

# Cliforge — Always-On Build, Push & README Rule

Whenever a build, feature update, UI change, or bug fix is completed in **Cliforge** (`https://github.com/LONERXONE-ops/clipsforge`), you MUST follow this workflow before finishing:

1. **Brand & Design Consistency:**
   - Strictly solid architectural colors ONLY — **Pure Black (`#000000` / `#0B0C10`)**, **Royal Dark Blue (`#172554` / `#1D4ED8`)**, and **Crisp White (`#FFFFFF`)** (with optional Crisp White light canvas). **NO glowing buttons, NO glowing backgrounds, NO gradients.**
   - Keep the official solid Cliforge `clip` logo assets (`resources/icon.png`, `resources/icon.ico`, `src/assets/logo-icon.png`, `src/assets/logo-white.png`, `src/assets/logo-black.png`) intact and never reintroduce old placeholder logos.
2. **Update Documentation Every Build:**
   - Update `README.md` with any newly added features, workflow changes, version badges, and release download links.
   - Append concise release notes for the build in `CHANGELOG.md`.
3. **Verify Before Pushing:**
   - Run `npm run typecheck` and `npm run build` and confirm exit code `0`.
   - Ensure NO secrets, `.env` files, local SQLite databases, `node_modules/`, or `release/*.exe` binaries are staged into git (keep `.gitignore` strict so the public repository stays clean and safe).
4. **Push Every Build & Tag Releases:**
   - Commit all public-safe changes with a clear conventional commit message and run `git push origin main`.
   - When cutting a new release (or whenever `package.json` version bumps to `X.Y.Z`), create and push tag `vX.Y.Z` (`git tag -a vX.Y.Z -m "Release vX.Y.Z"` && `git push origin vX.Y.Z`) so `.github/workflows/release.yml` automatically builds and publishes the GitHub Release + attached Windows `.exe` installers (which powers Cliforge's built-in **Updates** section).
5. **Auto-Delete Old Local Releases by Default:**
   - Whenever packaging a new local Windows release (`release/vX.Y.Z/`), ALWAYS run `node scripts/clean-old-releases.mjs` (or delete all older version folders and leftover `.exe` / `win-unpacked` artifacts in `release/`) once the new build succeeds so ONLY the latest release remains on local disk. Older releases stay archived on GitHub Releases.
