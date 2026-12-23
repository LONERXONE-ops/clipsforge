import fs from 'node:fs';
import path from 'node:path';
import type { CliforgeDatabase } from '../db/database';
import type { ClipItem, SourceVideo, StorageSummary } from '../../src/types/cliforge';

/**
 * Returns true strictly when targetPath resolves inside rootDir (never rootDir itself or outside).
 * Case-insensitive on Windows so drive-letter casing mismatches never bypass the guard.
 */
export function isPathInsideDir(targetPath: string | null | undefined, rootDir: string): boolean {
  if (!targetPath || !rootDir) return false;
  const resolvedTarget = path.resolve(targetPath);
  const resolvedRoot = path.resolve(rootDir);
  const rel = path.relative(
    process.platform === 'win32' ? resolvedRoot.toLowerCase() : resolvedRoot,
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget,
  );
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
}

function getPathSizeBytes(target: string): number {
  try {
    if (!fs.existsSync(target)) return 0;
    const stat = fs.statSync(target);
    if (!stat.isDirectory()) return stat.size;
    let total = 0;
    for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
      const full = path.join(target, entry.name);
      if (entry.isDirectory()) total += getPathSizeBytes(full);
      else {
        try {
          total += fs.statSync(full).size;
        } catch {
          /* ignore */
        }
      }
    }
    return total;
  } catch {
    return 0;
  }
}

function safeRemoveFile(filePath: string | null | undefined, allowedRoot: string): number {
  if (!filePath || !isPathInsideDir(filePath, allowedRoot)) return 0;
  try {
    if (!fs.existsSync(filePath)) return 0;
    const size = getPathSizeBytes(filePath);
    fs.rmSync(filePath, { recursive: true, force: true });
    return size;
  } catch {
    return 0;
  }
}

/**
 * Safely deletes Cliforge-managed disk files for a deleted clip (rendered MP4, thumbnail, and .ass subtitles).
 * Never deletes files outside <outputRoot>/clips and never deletes a thumbnail/output still shared by another clip.
 */
export function deleteManagedClipFiles(
  clip: ClipItem,
  remainingClips: ClipItem[],
  outputRoot: string,
): { deletedBytes: number; deletedCount: number } {
  const clipsRoot = path.join(outputRoot, 'clips');
  const norm = (p: string | null | undefined) =>
    p ? (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)) : '';

  const referenced = new Set<string>();
  for (const other of remainingClips) {
    if (other.id === clip.id) continue;
    if (other.outputPath) referenced.add(norm(other.outputPath));
    if (other.thumbnailPath) referenced.add(norm(other.thumbnailPath));
  }

  let deletedBytes = 0;
  let deletedCount = 0;

  const tryDelete = (p: string | null | undefined) => {
    if (!p) return;
    if (referenced.has(norm(p))) return;
    const freed = safeRemoveFile(p, clipsRoot);
    if (freed > 0) {
      deletedBytes += freed;
      deletedCount++;
    }
  };

  tryDelete(clip.outputPath);
  tryDelete(clip.thumbnailPath);

  // Also remove any sibling .ass caption files generated for this clip
  if (fs.existsSync(clipsRoot)) {
    const shortId = clip.id.slice(0, 8).toLowerCase();
    try {
      for (const entry of fs.readdirSync(clipsRoot)) {
        const lower = entry.toLowerCase();
        if ((lower.includes(shortId) || lower.includes(clip.id.toLowerCase())) && /\.(ass|srt|vtt|tmp)$/i.test(lower)) {
          const full = path.join(clipsRoot, entry);
          if (!referenced.has(norm(full))) {
            const freed = safeRemoveFile(full, clipsRoot);
            if (freed > 0) {
              deletedBytes += freed;
              deletedCount++;
            }
          }
        }
      }
    } catch {
      /* ignore */
    }
  }

  return { deletedBytes, deletedCount };
}

/**
 * Safely deletes Cliforge-managed disk files for a deleted source video AND its child clips.
 * External videos imported via "Import MP4" from outside <outputRoot>/sources are NEVER touched.
 */
export function deleteManagedSourceFiles(
  source: SourceVideo,
  sourceClips: ClipItem[],
  remainingClips: ClipItem[],
  outputRoot: string,
): { deletedBytes: number; deletedCount: number } {
  const sourcesRoot = path.join(outputRoot, 'sources');
  let deletedBytes = 0;
  let deletedCount = 0;

  // 1. Delete the dedicated per-source managed directory <outputRoot>/sources/<source.id>
  const sourceDir = path.join(sourcesRoot, source.id);
  if (fs.existsSync(sourceDir) && isPathInsideDir(sourceDir, sourcesRoot)) {
    const freed = safeRemoveFile(sourceDir, sourcesRoot);
    if (freed > 0) {
      deletedBytes += freed;
      deletedCount++;
    }
  }

  // 2. If localVideoPath or transcriptPath sits elsewhere inside managed sourcesRoot, remove it too
  if (source.localVideoPath && isPathInsideDir(source.localVideoPath, sourcesRoot)) {
    const freed = safeRemoveFile(source.localVideoPath, sourcesRoot);
    if (freed > 0) {
      deletedBytes += freed;
      deletedCount++;
    }
  }
  if (source.transcriptPath && isPathInsideDir(source.transcriptPath, sourcesRoot)) {
    const freed = safeRemoveFile(source.transcriptPath, sourcesRoot);
    if (freed > 0) {
      deletedBytes += freed;
      deletedCount++;
    }
  }

  // 3. Delete managed clip files belonging to this source
  for (const clip of sourceClips) {
    const res = deleteManagedClipFiles(clip, remainingClips, outputRoot);
    deletedBytes += res.deletedBytes;
    deletedCount += res.deletedCount;
  }

  return { deletedBytes, deletedCount };
}

/**
 * Calculates live disk usage for sources/, clips/, and orphaned files inside <outputRoot>.
 */
export function getStorageSummary(outputRoot: string, db: CliforgeDatabase): StorageSummary {
  const sourcesRoot = path.join(outputRoot, 'sources');
  const clipsRoot = path.join(outputRoot, 'clips');
  const sources = db.listSources();
  const clips = db.listClips();

  const knownSourceIds = new Set(sources.map((s) => s.id.toLowerCase()));
  const norm = (p: string | null | undefined) =>
    p ? (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)) : '';

  const knownClipFiles = new Set<string>();
  for (const c of clips) {
    if (c.outputPath) knownClipFiles.add(norm(c.outputPath));
    if (c.thumbnailPath) knownClipFiles.add(norm(c.thumbnailPath));
  }
  for (const s of sources) {
    if (s.thumbnailUrl && s.thumbnailUrl.startsWith('cliforge-media://local?path=')) {
      try {
        const u = new URL(s.thumbnailUrl);
        const p = u.searchParams.get('path');
        if (p) knownClipFiles.add(norm(p));
      } catch {
        /* ignore */
      }
    }
  }

  let sourcesBytes = 0;
  let sourcesCount = 0;
  let clipsBytes = 0;
  let clipsCount = 0;
  let orphanBytes = 0;
  let orphanCount = 0;

  if (fs.existsSync(sourcesRoot)) {
    try {
      for (const entry of fs.readdirSync(sourcesRoot)) {
        const full = path.join(sourcesRoot, entry);
        const sz = getPathSizeBytes(full);
        sourcesBytes += sz;
        sourcesCount++;
        if (!knownSourceIds.has(entry.toLowerCase())) {
          orphanBytes += sz;
          orphanCount++;
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (fs.existsSync(clipsRoot)) {
    try {
      for (const entry of fs.readdirSync(clipsRoot)) {
        const full = path.join(clipsRoot, entry);
        const sz = getPathSizeBytes(full);
        clipsBytes += sz;
        clipsCount++;
        if (!knownClipFiles.has(norm(full))) {
          orphanBytes += sz;
          orphanCount++;
        }
      }
    } catch {
      /* ignore */
    }
  }

  return {
    outputDirectory: outputRoot,
    sourcesBytes,
    sourcesCount,
    clipsBytes,
    clipsCount,
    orphanBytes,
    orphanCount,
    totalBytes: sourcesBytes + clipsBytes,
  };
}

/**
 * Deletes orphaned folders inside <outputRoot>/sources and orphaned files inside <outputRoot>/clips
 * that are no longer tracked in SQLite (skipping any active download source IDs).
 */
export function cleanOrphanedMediaFiles(
  outputRoot: string,
  db: CliforgeDatabase,
  activeSourceIds: Set<string> = new Set(),
): { freedBytes: number; removedCount: number } {
  const sourcesRoot = path.join(outputRoot, 'sources');
  const clipsRoot = path.join(outputRoot, 'clips');
  const sources = db.listSources();
  const clips = db.listClips();

  const knownSourceIds = new Set(sources.map((s) => s.id.toLowerCase()));
  for (const activeId of activeSourceIds) knownSourceIds.add(activeId.toLowerCase());

  const norm = (p: string | null | undefined) =>
    p ? (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)) : '';

  const knownClipFiles = new Set<string>();
  for (const c of clips) {
    if (c.outputPath) knownClipFiles.add(norm(c.outputPath));
    if (c.thumbnailPath) knownClipFiles.add(norm(c.thumbnailPath));
  }
  for (const s of sources) {
    if (s.thumbnailUrl && s.thumbnailUrl.startsWith('cliforge-media://local?path=')) {
      try {
        const u = new URL(s.thumbnailUrl);
        const p = u.searchParams.get('path');
        if (p) knownClipFiles.add(norm(p));
      } catch {
        /* ignore */
      }
    }
  }

  let freedBytes = 0;
  let removedCount = 0;

  if (fs.existsSync(sourcesRoot)) {
    try {
      for (const entry of fs.readdirSync(sourcesRoot)) {
        if (knownSourceIds.has(entry.toLowerCase())) continue;
        const full = path.join(sourcesRoot, entry);
        const freed = safeRemoveFile(full, sourcesRoot);
        if (freed >= 0 && !fs.existsSync(full)) {
          freedBytes += freed;
          removedCount++;
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (fs.existsSync(clipsRoot)) {
    try {
      for (const entry of fs.readdirSync(clipsRoot)) {
        const full = path.join(clipsRoot, entry);
        if (knownClipFiles.has(norm(full))) continue;
        const freed = safeRemoveFile(full, clipsRoot);
        if (freed >= 0 && !fs.existsSync(full)) {
          freedBytes += freed;
          removedCount++;
        }
      }
    } catch {
      /* ignore */
    }
  }

  return { freedBytes, removedCount };
}
