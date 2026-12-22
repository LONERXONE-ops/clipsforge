import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { app, shell } from 'electron';
import type { ReleaseAsset, ReleaseInfo, UpdateCheckResult } from '../../src/types/cliforge';

export const GITHUB_OWNER = 'LONERXONE-ops';
export const GITHUB_REPO = 'clipsforge';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;

function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split(/[.-]/).slice(0, 3).map((n) => Number(n) || 0);
  const pb = normalizeVersion(b).split(/[.-]/).slice(0, 3).map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export class AppUpdaterService {
  private updatesDir: string;

  constructor(userDataDir: string) {
    this.updatesDir = path.join(userDataDir, 'updates');
    fs.mkdirSync(this.updatesDir, { recursive: true });
    this.cleanupOldInstallers();
  }

  /**
   * Automatically removes stale partial downloads and previous-version installers
   * from %APPDATA%/cliforge/updates so old Setup .exe files never pile up on disk.
   */
  cleanupOldInstallers(keepFileName?: string): void {
    try {
      const currentVersion = this.getCurrentVersion();
      for (const entry of fs.readdirSync(this.updatesDir)) {
        if (keepFileName && entry === keepFileName) continue;
        const fullPath = path.join(this.updatesDir, entry);

        // Always remove interrupted .part downloads
        if (entry.endsWith('.part')) {
          try {
            fs.unlinkSync(fullPath);
          } catch {
            /* ignore */
          }
          continue;
        }

        // When saving a freshly downloaded installer, delete all other cached installers
        if (keepFileName) {
          if (/\.(exe|msi|blockmap)$/i.test(entry)) {
            try {
              fs.unlinkSync(fullPath);
            } catch {
              /* ignore */
            }
          }
          continue;
        }

        // On app startup, remove any installer whose version is <= the currently running version
        const verMatch = entry.match(/(\d+\.\d+\.\d+)/);
        if (verMatch && compareSemver(verMatch[1], currentVersion) <= 0) {
          try {
            fs.unlinkSync(fullPath);
          } catch {
            /* ignore */
          }
        }
      }
    } catch {
      /* ignore cleanup errors */
    }
  }

  getCurrentVersion(): string {
    return app.getVersion() || '2.8.1';
  }

  async checkForUpdates(): Promise<UpdateCheckResult> {
    const currentVersion = this.getCurrentVersion();
    const checkedAt = new Date().toISOString();

    try {
      const res = await fetch(
        `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=10`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `Cliforge/${currentVersion}`,
          },
        },
      );

      if (!res.ok) {
        if (res.status === 404) {
          return {
            currentVersion,
            repoUrl: GITHUB_REPO_URL,
            checkedAt,
            updateAvailable: false,
            latestRelease: null,
            allReleases: [],
            error: null,
          };
        }
        throw new Error(`GitHub API returned HTTP ${res.status}`);
      }

      const rawList: any[] = await res.json();
      const releases: ReleaseInfo[] = rawList
        .filter((r) => !r.draft)
        .map((r) => {
          const assets: ReleaseAsset[] = (r.assets ?? []).map((a: any) => {
            const name = String(a.name || '');
            const lower = name.toLowerCase();
            const kind: ReleaseAsset['kind'] =
              lower.includes('setup') && lower.endsWith('.exe')
                ? 'installer'
                : lower.includes('portable') && lower.endsWith('.exe')
                  ? 'portable'
                  : 'other';
            return {
              name,
              sizeBytes: Number(a.size ?? 0),
              downloadUrl: String(a.browser_download_url || ''),
              kind,
            };
          });

          const tagName = String(r.tag_name || 'v0.0.0');
          return {
            tagName,
            version: normalizeVersion(tagName),
            name: String(r.name || tagName),
            body: String(r.body || 'No release notes provided.'),
            publishedAt: String(r.published_at || r.created_at || checkedAt),
            htmlUrl: String(r.html_url || `${GITHUB_REPO_URL}/releases`),
            prerelease: Boolean(r.prerelease),
            assets,
          };
        });

      const stable = releases.find((r) => !r.prerelease) ?? releases[0] ?? null;
      const updateAvailable = Boolean(stable && compareSemver(stable.version, currentVersion) > 0);

      return {
        currentVersion,
        repoUrl: GITHUB_REPO_URL,
        checkedAt,
        updateAvailable,
        latestRelease: stable,
        allReleases: releases,
        error: null,
      };
    } catch (err: any) {
      return {
        currentVersion,
        repoUrl: GITHUB_REPO_URL,
        checkedAt,
        updateAvailable: false,
        latestRelease: null,
        allReleases: [],
        error: err.message || 'Unable to reach GitHub Releases right now.',
      };
    }
  }

  async downloadUpdateAsset(
    downloadUrl: string,
    fileName: string,
    onProgress?: (pct: number) => void,
  ): Promise<string> {
    if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//i.test(downloadUrl)) {
      throw new Error('Blocked update download from untrusted host.');
    }
    const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const destPath = path.join(this.updatesDir, safeName);
    const tmpPath = `${destPath}.part`;

    await this.streamDownload(downloadUrl, tmpPath, onProgress);
    if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    fs.renameSync(tmpPath, destPath);
    this.cleanupOldInstallers(safeName);
    return destPath;
  }

  async launchDownloadedInstaller(filePath: string): Promise<void> {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error('Downloaded update file could not be found.');
    }
    const errMsg = await shell.openPath(filePath);
    if (errMsg) throw new Error(errMsg);
  }

  private streamDownload(
    url: string,
    dest: string,
    onProgress?: (pct: number) => void,
    redirects = 0,
  ): Promise<void> {
    if (redirects > 8) return Promise.reject(new Error('Too many redirects while downloading update.'));
    if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//i.test(url)) {
      return Promise.reject(new Error('Blocked redirect to untrusted download host.'));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err: Error, stream?: fs.WriteStream) => {
        if (settled) return;
        settled = true;
        if (stream) {
          stream.close(() => {
            try {
              if (fs.existsSync(dest)) fs.unlinkSync(dest);
            } catch {
              /* ignore */
            }
            reject(err);
          });
        } else {
          try {
            if (fs.existsSync(dest)) fs.unlinkSync(dest);
          } catch {
            /* ignore */
          }
          reject(err);
        }
      };

      const req = https.get(
        url,
        { headers: { 'User-Agent': `Cliforge/${this.getCurrentVersion()}` }, family: 4 },
        (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          settled = true;
          this.streamDownload(nextUrl, dest, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fail(new Error(`Update download failed (HTTP ${res.statusCode})`));
          return;
        }

        const total = Number(res.headers['content-length'] ?? 0);
        let received = 0;
        let lastPct = -1;
        const out = fs.createWriteStream(dest);

        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (total > 0 && onProgress) {
            const pct = Math.min(100, Math.round((received / total) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              onProgress(pct);
            }
          }
        });

        res.on('error', (err) => fail(err, out));
        res.on('aborted', () => fail(new Error('Update download was interrupted before completion.'), out));

        res.pipe(out);
        out.on('finish', () => {
          out.close(() => {
            if (settled) return;
            if (total > 0 && received < total) {
              settled = true;
              try {
                if (fs.existsSync(dest)) fs.unlinkSync(dest);
              } catch {
                /* ignore */
              }
              reject(new Error(`Update download incomplete (${received}/${total} bytes). Please retry.`));
              return;
            }
            settled = true;
            resolve();
          });
        });
        out.on('error', (err) => fail(err, out));
      });
      req.setTimeout(60_000, () => {
        req.destroy(new Error('Update download timed out.'));
      });
      req.on('error', (err) => fail(err));
    });
  }
}
