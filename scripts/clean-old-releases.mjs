import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const releaseDir = path.join(rootDir, 'release');

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = String(pkg.version || '').trim();
const keepArgIndex = process.argv.indexOf('--keep');
const keepFolder =
  keepArgIndex >= 0 && process.argv[keepArgIndex + 1]
    ? process.argv[keepArgIndex + 1]
    : `v${version}`;

if (!fs.existsSync(releaseDir)) {
  console.log('[cliforge] No release/ directory to clean.');
  process.exit(0);
}

const hasVersionedFolder = fs.existsSync(path.join(releaseDir, keepFolder));
let removed = 0;

for (const entry of fs.readdirSync(releaseDir)) {
  if (entry === keepFolder) continue;
  // When running flat `electron-builder --win` into release/, preserve current-version installers
  if (!hasVersionedFolder && version && entry.includes(`-${version}.`)) continue;

  const target = path.join(releaseDir, entry);
  try {
    fs.rmSync(target, { recursive: true, force: true });
    removed++;
    console.log(`[cliforge] Removed old release artifact: release/${entry}`);
  } catch (err) {
    console.warn(`[cliforge] Could not remove release/${entry}:`, err?.message || err);
  }
}

console.log(
  `[cliforge] Release cleanup complete (kept ${hasVersionedFolder ? `release/${keepFolder}` : `v${version} installers`}, removed ${removed} old item(s)).`,
);
