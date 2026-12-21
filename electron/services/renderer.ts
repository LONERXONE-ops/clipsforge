import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryManager } from './binaries';
import type { CaptionStyle, ClipItem, FramingMode, TranscriptCue } from '../../src/types/cliforge';

const execFileAsync = promisify(execFile);

function formatAssTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}').replace(/\r?\n/g, ' ');
}

function escapeFilterPath(filePath: string): string {
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "'\\''");
}

export class VideoRendererService {
  constructor(private binaries: BinaryManager) {}

  buildAssSubtitles(
    cues: TranscriptCue[],
    clipStartSec: number,
    clipEndSec: number,
    style: CaptionStyle,
    isVertical: boolean,
  ): string {
    const playResX = isVertical ? 1080 : 1920;
    const playResY = isVertical ? 1920 : 1080;
    const marginV = isVertical ? 310 : 95;
    const fontSize = isVertical ? 76 : 58;

    // ASS colors use &HAABBGGRR format
    const styleSpecs: Record<
      Exclude<CaptionStyle, 'none'>,
      { font: string; primary: string; highlight: string; outline: string; back: string; borderStyle: number; outlineW: number }
    > = {
      royal_solid: {
        font: 'Arial Black',
        primary: '&H00FFFFFF',
        highlight: '&H00D84E1D', // #1D4ED8 Royal Blue in BGR
        outline: '&H00000000',
        back: '&H90000000',
        borderStyle: 1,
        outlineW: 7,
      },
      monochrome_bold: {
        font: 'Arial Black',
        primary: '&H00FFFFFF',
        highlight: '&H00E5E7EB',
        outline: '&H00000000',
        back: '&HD8000000',
        borderStyle: 3,
        outlineW: 12,
      },
      hormozi_gold: {
        font: 'Impact',
        primary: '&H000AD6FF',
        highlight: '&H00FFFFFF',
        outline: '&H00000000',
        back: '&H90000000',
        borderStyle: 1,
        outlineW: 7,
      },
      clean_minimal: {
        font: 'Segoe UI Semibold',
        primary: '&H00FFFFFF',
        highlight: '&H00FFFFFF',
        outline: '&H00000000',
        back: '&HA6000000',
        borderStyle: 3,
        outlineW: 10,
      },
    };

    const resolvedKey: Exclude<CaptionStyle, 'none'> =
      style === 'none' || !(style in styleSpecs) ? 'royal_solid' : style;
    const spec = styleSpecs[resolvedKey];

    const header = [
      '[Script Info]',
      'ScriptType: v4.00+',
      `PlayResX: ${playResX}`,
      `PlayResY: ${playResY}`,
      'WrapStyle: 2',
      'ScaledBorderAndShadow: yes',
      '',
      '[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      `Style: Default,${spec.font},${fontSize},${spec.primary},${spec.highlight},${spec.outline},${spec.back},-1,0,0,0,100,100,0,0,${spec.borderStyle},${spec.outlineW},3,2,65,65,${marginV},1`,
      '',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ];

    const events: string[] = [];
    const clipLen = Math.max(1, clipEndSec - clipStartSec);

    const activeCues = cues
      .filter((c) => c.end > clipStartSec && c.start < clipEndSec && c.text.trim().length > 0)
      .map((c) => ({
        start: Math.max(0, c.start - clipStartSec),
        end: Math.min(clipLen, c.end - clipStartSec),
        text: c.text.trim(),
      }));

    // Split each cue into punchy 3-word beats with word-highlight styling
    for (const cue of activeCues) {
      const words = cue.text.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      const chunkSize = isVertical ? 3 : 5;
      const chunks: string[][] = [];
      for (let i = 0; i < words.length; i += chunkSize) {
        chunks.push(words.slice(i, i + chunkSize));
      }
      const totalDur = Math.max(0.25, cue.end - cue.start);
      const step = totalDur / chunks.length;

      chunks.forEach((chunk, idx) => {
        const t0 = cue.start + idx * step;
        const t1 = Math.min(clipLen, t0 + step);
        const rawWords = chunk.map((w) => escapeAssText(style === 'hormozi_gold' ? w.toUpperCase() : w));
        // Highlight punch word (longest or last word in chunk)
        let focusIdx = rawWords.length - 1;
        rawWords.forEach((w, wi) => {
          if (w.length > rawWords[focusIdx].length) focusIdx = wi;
        });

        const formatted = rawWords
          .map((w, wi) =>
            wi === focusIdx && style !== 'clean_minimal'
              ? `{\\c${spec.highlight}\\fscx108\\fscy108}${w}{\\c${spec.primary}\\fscx100\\fscy100}`
              : w,
          )
          .join(' ');

        events.push(`Dialogue: 0,${formatAssTime(t0)},${formatAssTime(t1)},Default,,0,0,0,,${formatted}`);
      });
    }

    return [...header, ...events, ''].join('\n');
  }

  private buildVideoFilter(framing: FramingMode, cropOffsetX: number, assPath: string | null): string {
    const subSuffix = assPath ? `,ass='${escapeFilterPath(assPath)}'` : '';
    const bias = Math.max(-1, Math.min(1, cropOffsetX));

    if (framing === 'original') {
      return `[0:v]scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2${subSuffix}[vout]`;
    }

    if (framing === 'blur_pad') {
      return [
        `[0:v]split=2[bg][fg]`,
        `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:6[bgblur]`,
        `[fg]scale=1080:-2:force_original_aspect_ratio=decrease[fgscaled]`,
        `[bgblur][fgscaled]overlay=(W-w)/2:(H-h)/2${subSuffix}[vout]`,
      ].join(';');
    }

    if (framing === 'split_gaming') {
      // Top 36% (1080x688) focuses on facecam/top-center/offset, bottom 64% (1080x1232) shows wide gameplay action
      const camXExpr = `'max(0,min(iw-iw*0.42,(iw-iw*0.42)/2+(iw*0.26)*${bias.toFixed(3)}))'`;
      return [
        `[0:v]split=2[cam][game]`,
        `[cam]crop=w='iw*0.42':h='ih*0.52':x=${camXExpr}:y='ih*0.04',scale=1080:688:force_original_aspect_ratio=increase,crop=1080:688[top]`,
        `[game]scale=1080:1232:force_original_aspect_ratio=increase,crop=1080:1232[bottom]`,
        `[top][bottom]vstack=inputs=2${subSuffix}[vout]`,
      ].join(';');
    }

    // Default: smart_vertical (9:16 crisp crop with horizontal offset bias — safe for both landscape & portrait sources)
    const xExpr = `'max(0,min(iw-1080,(iw-1080)/2+((iw-1080)/2)*${bias.toFixed(3)}))'`;
    return `[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=w=1080:h=1920:x=${xExpr}:y='(ih-1920)/2'${subSuffix}[vout]`;
  }

  async renderClip(
    sourceVideoPath: string,
    clip: ClipItem,
    outputRootDir: string,
    onProgress?: (pct: number) => void,
  ): Promise<{ outputPath: string; thumbnailPath: string | null }> {
    const ffmpeg = this.binaries.getFfmpegPath();
    const clipsDir = path.join(outputRootDir, 'clips');
    fs.mkdirSync(clipsDir, { recursive: true });

    const safeSlug = clip.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'clip';

    const outputPath = path.join(clipsDir, `${safeSlug}-${clip.id.slice(0, 6)}.mp4`);
    const thumbnailPath = path.join(clipsDir, `${safeSlug}-${clip.id.slice(0, 6)}.jpg`);
    const assPath = path.join(clipsDir, `${clip.id}.ass`);

    const isVertical = clip.framingMode !== 'original';
    let useAssPath: string | null = null;

    if (clip.captionStyle !== 'none' && clip.cues.length > 0) {
      const assContent = this.buildAssSubtitles(clip.cues, clip.startSec, clip.endSec, clip.captionStyle, isVertical);
      fs.writeFileSync(assPath, assContent, 'utf8');
      useAssPath = assPath;
    }

    const durationSec = Math.max(2, clip.endSec - clip.startSec);
    const filterComplex = this.buildVideoFilter(clip.framingMode, clip.cropOffsetX, useAssPath);

    const args = [
      '-y',
      '-ss',
      clip.startSec.toFixed(2),
      '-t',
      durationSec.toFixed(2),
      '-i',
      sourceVideoPath,
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-map',
      '0:a?',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      '-progress',
      'pipe:1',
      outputPath,
    ];

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(ffmpeg, args, { windowsHide: true });
        let stderr = '';

        child.stdout.on('data', (buf: Buffer) => {
          const text = buf.toString('utf8');
          const match = text.match(/out_time_us=(\d+)/);
          if (match && onProgress) {
            const outSec = Number(match[1]) / 1_000_000;
            const pct = Math.min(99, Math.max(1, Math.round((outSec / durationSec) * 100)));
            onProgress(pct);
          }
        });

        child.stderr.on('data', (buf: Buffer) => {
          stderr += buf.toString('utf8');
        });

        child.on('error', reject);
        child.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg render failed (code ${code}): ${stderr.slice(-500)}`));
        });
      });
    } finally {
      // Always clean up temporary .ass file even if FFmpeg fails
      if (fs.existsSync(assPath)) {
        try {
          fs.unlinkSync(assPath);
        } catch {
          /* ignore */
        }
      }
    }

    // Extract preview thumbnail from ~35% into the rendered clip
    let finalThumbPath: string | null = null;
    try {
      const thumbAt = Math.max(0.5, Math.min(durationSec - 0.5, durationSec * 0.35));
      await execFileAsync(
        ffmpeg,
        ['-y', '-ss', thumbAt.toFixed(2), '-i', outputPath, '-frames:v', '1', '-q:v', '3', thumbnailPath],
        { timeout: 15_000, windowsHide: true },
      );
      if (fs.existsSync(thumbnailPath)) {
        finalThumbPath = thumbnailPath;
      }
    } catch {
      /* thumbnail is optional */
    }

    if (onProgress) onProgress(100);
    return { outputPath, thumbnailPath: finalThumbPath };
  }

  async extractSourceThumbnail(sourceVideoPath: string, targetPath: string, atSec = 2): Promise<string | null> {
    const ffmpeg = this.binaries.getFfmpegPath();
    try {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      const safeAt = Math.max(0.2, Number.isFinite(atSec) ? atSec : 2);
      await execFileAsync(
        ffmpeg,
        ['-y', '-ss', safeAt.toFixed(2), '-i', sourceVideoPath, '-frames:v', '1', '-q:v', '4', targetPath],
        { timeout: 15_000, windowsHide: true },
      );
      return fs.existsSync(targetPath) ? targetPath : null;
    } catch {
      return null;
    }
  }
}
