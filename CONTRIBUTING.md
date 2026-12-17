# Contributing to Cliforge

Thanks for helping improve **Cliforge**!

## Local Development Setup

### Prerequisites
- **Node.js 20+** (Windows x64 recommended)
- **Git**

### Run Locally
```bash
git clone https://github.com/LONERXONE-ops/clipsforge.git
cd clipsforge
npm install
# If your npm version gates install scripts, ensure Electron/FFmpeg/esbuild binaries are initialized:
node node_modules/esbuild/install.js
node node_modules/ffmpeg-static/install.js
node node_modules/electron/install.js

npm run start
```

### Build Shareable Windows Installers
```bash
npm run typecheck
npm run pack:win
```

Outputs are generated in `release/`:
- `Cliforge-Setup-<version>.exe`
- `Cliforge-Portable-<version>.exe`

## Brand Guidelines
Cliforge uses three core colors:
- **Black Pearl:** `#04141E`
- **Turquoise Sea:** `#64DBE8`
- **Flush Orange:** `#FF6D04`

## Pull Request Checklist
- Run `npm run typecheck` and `npm run build` cleanly.
- Update `README.md` and `CHANGELOG.md` for user-facing changes.
- Never commit API keys, `.env` files, SQLite databases, or compiled `.exe` binaries.
