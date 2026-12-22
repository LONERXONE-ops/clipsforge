---
description: Enforce pushing every verified Cliforge build to GitHub, updating README.md and CHANGELOG.md, and tagging releases.
---

# Push Every Build & Update README Rule

For every verified build in this repository (`LONERXONE-ops/clipsforge`):

1. **Update `README.md` & `CHANGELOG.md`**: Reflect all user-facing changes, current version, and latest download links.
2. **Public Hygiene Check**: Confirm `.gitignore` excludes `node_modules/`, `dist/`, `dist-electron/`, `release/`, `*.sqlite*`, and `.env*` — never commit personal tokens or local databases.
3. **Verify Build**: Run `npm run typecheck` and `npm run build`.
4. **Push to GitHub**: Commit changes and push to `origin main`.
5. **Publish Release**: When `package.json` version increments (`vX.Y.Z`), tag and push `vX.Y.Z` so GitHub Actions builds and publishes the Windows installer & portable `.exe` to GitHub Releases for the in-app **Updates** tab.
6. **Clean Old Local Builds by Default**: After packaging a new local release into `release/vX.Y.Z/`, automatically delete all previous version folders and loose `.exe` / `win-unpacked` artifacts in `release/` (`node scripts/clean-old-releases.mjs`) so only the latest local build stays on disk.
