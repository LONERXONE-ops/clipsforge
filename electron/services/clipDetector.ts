import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryManager } from './binaries';
import type { AppSettings, TranscriptCue } from '../../src/types/cliforge';

const execFileAsync = promisify(execFile);

export interface DetectedClipCandidate {
  title: string;
  captionText: string;
  hashtags: string;
  startSec: number;
  endSec: number;
  viralScore: number;
  scoreBreakdown: {
    hook: number;
    energy: number;
    pacing: number;
    quotability: number;
  };
  reason: string;
  engineUsed: string;
  transcriptExcerpt: string;
  cues: TranscriptCue[];
}

const HOOK_WORDS = [
  'secret', 'never', 'mistake', 'stop', 'nobody', 'actually', 'crazy', 'insane',
  'million', 'billion', 'truth', 'lie', 'warning', 'why', 'how', 'hack', 'trick',
  'first', 'worst', 'best', 'impossible', 'wait', 'listen', 'imagine', 'problem',
  'money', 'viral', 'broke', 'rich', 'killed', 'destroyed', 'exposed', 'shocking',
  'unbelievable', 'rule', 'formula', 'exact', 'literally', 'everyone', 'wrong',
];

const EMOTION_WORDS = [
  'love', 'hate', 'scared', 'insane', 'wild', 'bro', 'damn', 'wow', 'omg',
  'genius', 'stupid', 'failed', 'win', 'lost', 'cry', 'laugh', 'angry', 'mind',
  'blown', 'real', 'honest', 'brutal', 'obsessed', 'addicted',
];

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(cleaned) || 0;
}

export function parseSubtitleFile(filePath: string): TranscriptCue[] {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');

  if (filePath.endsWith('.json3')) {
    try {
      const parsed = JSON.parse(raw);
      const events: any[] = parsed.events ?? [];
      const cues: TranscriptCue[] = [];
      for (const ev of events) {
        if (!ev.segs) continue;
        const text = ev.segs.map((s: any) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const start = Number(ev.tStartMs ?? 0) / 1000;
        const end = start + Math.max(0.5, Number(ev.dDurationMs ?? 2000) / 1000);
        cues.push({ start, end, text });
      }
      return deduplicateRollingCues(cues);
    } catch {
      return [];
    }
  }

  // VTT / SRT parser
  const lines = raw.replace(/\r/g, '').split('\n');
  const cues: TranscriptCue[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const match = line.match(/^(\d{1,2}:?\d{2}:\d{2}[.,]\d{2,3})\s*-->\s*(\d{1,2}:?\d{2}:\d{2}[.,]\d{2,3})/);
    if (match) {
      const start = parseTimestamp(match[1]);
      const end = parseTimestamp(match[2]);
      const textLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        textLines.push(lines[i].trim());
        i++;
      }
      const cleanText = textLines
        .join(' ')
        .replace(/<[^>]+>/g, '') // strip VTT karaoke tags
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\[.*?\]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (cleanText && end > start) {
        cues.push({ start, end, text: cleanText });
      }
    }
    i++;
  }

  return deduplicateRollingCues(cues);
}

/**
 * YouTube auto-generated VTT subtitles often repeat the previous line as rolling two-line blocks.
 * This trims duplicated prefixes so burned-in captions stay crisp and natural.
 */
function deduplicateRollingCues(cues: TranscriptCue[]): TranscriptCue[] {
  const out: TranscriptCue[] = [];
  let prevFull = '';

  for (const cue of cues) {
    let text = cue.text;
    if (prevFull && text.startsWith(prevFull) && text.length > prevFull.length) {
      text = text.slice(prevFull.length).trim();
    } else if (prevFull === text) {
      continue;
    }

    // Also avoid tiny <0.08s artifact cues
    if (cue.end - cue.start < 0.08 && out.length > 0) {
      continue;
    }

    prevFull = cue.text;
    if (!text) continue;

    // Merge consecutive tiny overlaps with identical text
    const last = out[out.length - 1];
    if (last && last.text.toLowerCase() === text.toLowerCase()) {
      last.end = Math.max(last.end, cue.end);
      continue;
    }
    out.push({ start: cue.start, end: cue.end, text });
  }
  return out;
}

export class ClipDetectorService {
  constructor(
    private binaries: BinaryManager,
    private resourcesDir: string,
  ) {}

  /**
   * Measures per-second audio loudness (dB) across the video using FFmpeg ebur128.
   * Fast on CPU and works even when a stream/local video has no subtitles.
   */
  async measureAudioEnergy(videoPath: string, durationSec: number): Promise<number[]> {
    const ffmpeg = this.binaries.getFfmpegPath();
    const totalSec = Math.max(1, Math.ceil(durationSec || 60));
    const buckets = new Array<number>(totalSec).fill(-35);
    const counts = new Array<number>(totalSec).fill(0);

    try {
      const { stderr } = await execFileAsync(
        ffmpeg,
        ['-i', videoPath, '-vn', '-af', 'ebur128=framelog=verbose', '-f', 'null', '-'],
        { timeout: 120_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
      );

      const regex = /t:\s*([\d.]+)\s+.*?M:\s*(-?[\d.]+)/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(stderr)) !== null) {
        const sec = Math.floor(Number(match[1]));
        const momentaryDb = Number(match[2]);
        if (sec >= 0 && sec < totalSec && Number.isFinite(momentaryDb) && momentaryDb > -90) {
          if (counts[sec] === 0) buckets[sec] = momentaryDb;
          else buckets[sec] = (buckets[sec] * counts[sec] + momentaryDb) / (counts[sec] + 1);
          counts[sec]++;
        }
      }
    } catch {
      // Fallback: flat baseline energy
    }

    return buckets;
  }

  async detectClips(params: {
    videoPath: string;
    transcriptPath: string | null;
    sourceTitle: string;
    durationSec: number;
    settings: AppSettings;
    cloudApiKey: string | null;
    onLog?: (msg: string) => void;
  }): Promise<DetectedClipCandidate[]> {
    const { videoPath, transcriptPath, sourceTitle, durationSec, settings, cloudApiKey, onLog } = params;

    // 1. If ClipsAI Python Bridge is chosen & available, run the official ClipsAI worker first
    if (settings.clipEngine === 'clipsai_python') {
      const py = await this.binaries.detectPython();
      if (py.path && py.hasClipsAi) {
        onLog?.('Running authentic local ClipsAI Python engine...');
        try {
          const workerPath = path.join(this.resourcesDir, 'clipsai_worker.py');
          const { stdout } = await execFileAsync(
            py.path,
            [
              workerPath,
              'detect',
              '--video',
              videoPath,
              '--min-sec',
              String(settings.minClipSec),
              '--max-sec',
              String(settings.maxClipSec),
              '--max-clips',
              String(settings.maxClipsPerVideo),
            ],
            { timeout: 600_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
          );
          const parsed = JSON.parse(stdout.trim());
          if (parsed.ok && Array.isArray(parsed.clips) && parsed.clips.length > 0) {
            const energy = await this.measureAudioEnergy(videoPath, durationSec);
            return parsed.clips.map((c: any, idx: number) =>
              this.scoreWindow(
                c.startSec,
                c.endSec,
                c.cues ?? [],
                energy,
                sourceTitle,
                idx,
                'clipsai_python',
              ),
            );
          }
        } catch (err: any) {
          onLog?.(`ClipsAI Python bridge warning (${err.message}); falling back to Fast Local Engine.`);
        }
      } else {
        onLog?.('ClipsAI Python package not detected on this PC — automatically using Fast Local Engine.');
      }
    }

    // 2. Fast Local Engine: instant caption parse + FFmpeg audio energy peaks
    onLog?.('Extracting transcript & scanning FFmpeg audio energy peaks...');
    const cues = transcriptPath ? parseSubtitleFile(transcriptPath) : [];
    const energy = await this.measureAudioEnergy(videoPath, durationSec);

    let candidates = this.detectLocalFast(cues, energy, durationSec, sourceTitle, settings);

    // 3. Optional fast Cloud AI upgrade (Groq / OpenAI / Gemini) for viral hook scoring & titles
    if (
      (settings.clipEngine === 'hybrid_cloud' || settings.cloudAiProvider !== 'none') &&
      cloudApiKey &&
      cues.length > 4
    ) {
      try {
        onLog?.(`Boosting viral titles & hook rankings via ${settings.cloudAiProvider.toUpperCase()}...`);
        candidates = await this.enhanceWithCloudAI(candidates, sourceTitle, settings, cloudApiKey);
      } catch (err: any) {
        onLog?.(`Cloud AI boost skipped (${err.message}); keeping fast local scores.`);
      }
    }

    return candidates;
  }

  private detectLocalFast(
    cues: TranscriptCue[],
    energy: number[],
    durationSec: number,
    sourceTitle: string,
    settings: AppSettings,
  ): DetectedClipCandidate[] {
    const safeDuration = Math.max(durationSec || 60, cues.at(-1)?.end ?? 60);
    const minLen = Math.min(settings.minClipSec, Math.max(10, Math.floor(safeDuration * 0.6)));
    const maxLen = Math.min(settings.maxClipSec, safeDuration);
    const targetLen = Math.round((minLen + maxLen) / 2);

    const rawWindows: DetectedClipCandidate[] = [];

    if (cues.length >= 1) {
      // Slide across sentence/cue anchors for super clean cuts
      const strideSec = Math.max(6, Math.round(minLen / 3));
      let nextAnchor = 0;

      for (let i = 0; i < cues.length; i++) {
        const start = cues[i].start;
        if (start < nextAnchor) continue;
        if (safeDuration - start < minLen) break;

        // Find best closing cue within [minLen, maxLen]
        let endIdx = i;
        let bestEnd = Math.min(safeDuration, start + targetLen);
        for (let j = i + 1; j < cues.length; j++) {
          const span = cues[j].end - start;
          if (span < minLen) {
            endIdx = j;
            continue;
          }
          if (span > maxLen) break;
          endIdx = j;
          bestEnd = cues[j].end;
          if (/[.!?]$/.test(cues[j].text.trim())) {
            break;
          }
        }

        const sliceCues = cues.slice(i, endIdx + 1);
        const end = Math.min(safeDuration, Math.max(start + minLen, bestEnd));
        rawWindows.push(this.scoreWindow(start, end, sliceCues, energy, sourceTitle, rawWindows.length, 'local_fast'));
        nextAnchor = start + strideSec;
      }
    } else {
      // Audio-energy peak detection (ideal for Twitch gameplay / uncaptioned local MP4s)
      const step = Math.max(8, Math.floor(targetLen / 2));
      for (let start = 0; start + minLen <= safeDuration; start += step) {
        const end = Math.min(safeDuration, start + targetLen);
        rawWindows.push(this.scoreWindow(start, end, [], energy, sourceTitle, rawWindows.length, 'local_audio_peaks'));
      }
    }

    // Fallback if video is already short (< minLen)
    if (rawWindows.length === 0) {
      rawWindows.push(this.scoreWindow(0, safeDuration, cues, energy, sourceTitle, 0, 'local_fast'));
    }

    // Sort by viral score descending and pick top non-overlapping clips
    rawWindows.sort((a, b) => b.viralScore - a.viralScore);
    const chosen: DetectedClipCandidate[] = [];
    for (const cand of rawWindows) {
      if (chosen.length >= settings.maxClipsPerVideo) break;
      const overlaps = chosen.some(
        (c) => Math.min(c.endSec, cand.endSec) - Math.max(c.startSec, cand.startSec) > 5,
      );
      if (!overlaps) chosen.push(cand);
    }

    // Return chronologically ordered or by score (score desc is best for Clip Studio)
    return chosen.sort((a, b) => b.viralScore - a.viralScore);
  }

  private scoreWindow(
    startSec: number,
    endSec: number,
    cues: TranscriptCue[],
    energy: number[],
    sourceTitle: string,
    index: number,
    engineUsed: string,
  ): DetectedClipCandidate {
    const dur = Math.max(1, endSec - startSec);
    const fullText = cues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
    const words = fullText ? fullText.split(/\s+/) : [];
    const lower = fullText.toLowerCase();
    const openingText = words.slice(0, 18).join(' ').toLowerCase();

    // 1. Audio Energy Score (0-100)
    const startIdx = Math.max(0, Math.floor(startSec));
    const endIdx = Math.min(energy.length - 1, Math.ceil(endSec));
    let avgDb = -26;
    let peakDb = -20;
    if (energy.length > 0 && endIdx >= startIdx) {
      let sum = 0;
      let count = 0;
      peakDb = -90;
      for (let s = startIdx; s <= endIdx; s++) {
        sum += energy[s];
        if (energy[s] > peakDb) peakDb = energy[s];
        count++;
      }
      avgDb = count > 0 ? sum / count : -26;
    }
    const overallMean =
      energy.length > 0 ? energy.reduce((acc, v) => acc + v, 0) / energy.length : -26;
    const energyLift = Math.max(-6, Math.min(10, avgDb - overallMean));
    const dynamicPeak = Math.max(0, Math.min(14, peakDb - avgDb));
    const energyScore = Math.round(Math.max(45, Math.min(99, 68 + energyLift * 2.6 + dynamicPeak * 1.1)));

    // 2. Hook Score (0-100)
    let hookScore = 64;
    if (openingText.includes('?')) hookScore += 14;
    for (const hw of HOOK_WORDS) {
      if (openingText.includes(hw)) hookScore += 6;
    }
    if (/\b\d+\b/.test(openingText)) hookScore += 7;
    hookScore = Math.min(99, Math.max(48, Math.round(hookScore)));

    // 3. Pacing Score (0-100)
    const wps = words.length / dur;
    let pacingScore = 72;
    if (words.length > 0) {
      if (wps >= 2.2 && wps <= 3.9) pacingScore = 92;
      else if (wps >= 1.6 && wps <= 4.5) pacingScore = 82;
      else pacingScore = 62;
    } else {
      pacingScore = Math.min(94, energyScore);
    }

    // 4. Quotability Score (0-100)
    let quotabilityScore = 68;
    for (const ew of EMOTION_WORDS) {
      if (lower.includes(ew)) quotabilityScore += 4;
    }
    if (/[!?]/.test(fullText.slice(-40))) quotabilityScore += 8;
    if (fullText.length > 140 && fullText.length < 700) quotabilityScore += 8;
    quotabilityScore = Math.min(99, Math.max(52, Math.round(quotabilityScore)));

    const viralScore = Math.round(
      hookScore * 0.32 + energyScore * 0.28 + pacingScore * 0.2 + quotabilityScore * 0.2,
    );

    const reasons: string[] = [];
    if (hookScore >= 82) reasons.push('Strong scroll-stopping hook');
    if (energyScore >= 82) reasons.push('High audio energy spike');
    if (pacingScore >= 85) reasons.push('Tight retention pacing');
    if (quotabilityScore >= 80) reasons.push('High-impact quotable payoff');
    if (reasons.length === 0) reasons.push('Clean standalone highlight segment');

    const title = this.generateClipTitle(fullText, sourceTitle, index, energyScore, hookScore);
    const hashtags = this.generateHashtags(fullText, sourceTitle);
    const captionText = this.generateClipDescription(title, fullText, sourceTitle, reasons);

    return {
      title,
      captionText,
      hashtags,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      viralScore,
      scoreBreakdown: {
        hook: hookScore,
        energy: energyScore,
        pacing: pacingScore,
        quotability: quotabilityScore,
      },
      reason: reasons.join(' • '),
      engineUsed,
      transcriptExcerpt: fullText || `High-energy audio peak detected from ${Math.round(startSec)}s to ${Math.round(endSec)}s.`,
      cues,
    };
  }

  private generateClipTitle(
    transcript: string,
    sourceTitle: string,
    index: number,
    energyScore: number,
    hookScore: number,
  ): string {
    if (transcript) {
      const sentence = transcript
        .split(/[.!?]/)
        .map((s) => s.trim())
        .find((s) => s.length >= 18 && s.length <= 82);
      if (sentence) {
        const capped = sentence.charAt(0).toUpperCase() + sentence.slice(1);
        return capped.length > 72 ? `${capped.slice(0, 69)}...` : capped;
      }
      const shortWords = transcript.split(/\s+/).slice(0, 10).join(' ');
      if (shortWords.length >= 12) {
        return `${shortWords.charAt(0).toUpperCase() + shortWords.slice(1)}...`;
      }
    }
    const cleanSource = sourceTitle
      .replace(/\[.*?\]|\(.*?\)/g, '')
      .replace(/[^\w\s'&!-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 56);

    const angles = [
      `Wait till the end — ${cleanSource}`,
      `${cleanSource} (Best Moment)`,
      `Nobody expected this in ${cleanSource}`,
      `${cleanSource} — Peak Reaction`,
      `This moment from ${cleanSource}`,
    ];
    if (energyScore >= 85 && index === 0) return `${cleanSource || 'Highlight'} (Wildest Moment)`.slice(0, 92);
    if (hookScore >= 85 && index === 1) return `Wait for this — ${cleanSource || 'Highlight'}`.slice(0, 92);
    return (angles[index % angles.length] || cleanSource || `Highlight Cut #${index + 1}`).slice(0, 92);
  }

  private generateClipDescription(
    title: string,
    transcript: string,
    sourceTitle: string,
    reasons: string[],
  ): string {
    const cleanSource = sourceTitle.replace(/\s+/g, ' ').trim();
    if (transcript && transcript.length >= 25) {
      const snippet = transcript.slice(0, 155).trim();
      return `${title}\n\n"${snippet}${transcript.length > 155 ? '...' : ''}"\n\nWhat do you think? Drop your take below.`;
    }
    const highlightNote = reasons[0] ? `${reasons[0]} from "${cleanSource}".` : `Top highlight cut from "${cleanSource}".`;
    return `${title}\n\n${highlightNote}\nDrop a comment if you want Part 2 and subscribe for more daily clips.`;
  }

  private generateHashtags(transcript: string, sourceTitle: string): string {
    const combined = `${sourceTitle} ${transcript}`.toLowerCase();
    const tags = new Set<string>(['#shorts', '#viral', '#clips', '#fyp']);

    // Extract meaningful topic keywords directly from source title (e.g. #davido, #n3on, #nigeria, #mrbeast)
    const stopWords = new Set([
      'the', 'and', 'for', 'with', 'this', 'that', 'from', 'into', 'your', 'about',
      'what', 'when', 'where', 'have', 'been', 'will', 'just', 'they', 'them', 'their',
      'shows', 'show', 'video', 'real', 'life', 'part', 'full', 'live', 'best', 'most',
      'streets', 'recreated', 'games', 'moment', 'viral', 'shorts', 'clips', 'watch',
    ]);
    const titleWords = sourceTitle
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && w.length <= 18 && !stopWords.has(w.toLowerCase()) && !/^\d+$/.test(w));

    for (const w of titleWords.slice(0, 3)) {
      tags.add(`#${w.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
    }

    if (/ai|tech|code|app|software|startup/.test(combined)) tags.add('#tech').add('#ai');
    if (/game|gaming|twitch|stream|clutch|win|irl/.test(combined)) tags.add('#streamer').add('#gaming');
    if (/money|business|crypto|invest|rich|wealth/.test(combined)) tags.add('#business').add('#entrepreneur');
    if (/podcast|interview|story|crazy|truth/.test(combined)) tags.add('#podcast').add('#trending');
    if (/music|concert|afrobeats|rap|song/.test(combined)) tags.add('#music');
    return Array.from(tags).slice(0, 7).join(' ');
  }

  private async enhanceWithCloudAI(
    candidates: DetectedClipCandidate[],
    sourceTitle: string,
    settings: AppSettings,
    apiKey: string,
  ): Promise<DetectedClipCandidate[]> {
    const payloadSummary = candidates.map((c, idx) => ({
      idx,
      startSec: c.startSec,
      endSec: c.endSec,
      excerpt: c.transcriptExcerpt.slice(0, 420),
    }));

    const prompt = `You are a viral short-form video strategist for YouTube Shorts, TikTok, and X.
Source video: "${sourceTitle}"
Rewrite titles, social captions, hashtags, viralScore (60-99), and a concise 1-line reason for these candidate clips.
Return ONLY valid JSON array matching: [{"idx":0,"title":"...","captionText":"...","hashtags":"#...","viralScore":92,"reason":"..."}]
Candidates: ${JSON.stringify(payloadSummary)}`;

    let rawJson = '';

    if (settings.cloudAiProvider === 'groq' || settings.cloudAiProvider === 'openai') {
      const endpoint =
        settings.cloudAiProvider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';
      const model =
        settings.cloudAiModel ||
        (settings.cloudAiProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: any = await res.json();
      rawJson = data?.choices?.[0]?.message?.content ?? '';
    } else if (settings.cloudAiProvider === 'gemini') {
      const model = settings.cloudAiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: any = await res.json();
      rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    }

    const match = rawJson.match(/\[[\s\S]*\]/);
    if (!match) return candidates;
    const updates: any[] = JSON.parse(match[0]);

    return candidates
      .map((cand, idx) => {
        const up = updates.find((u) => u.idx === idx);
        if (!up) return cand;
        return {
          ...cand,
          title: typeof up.title === 'string' && up.title.trim() ? up.title.trim() : cand.title,
          captionText: typeof up.captionText === 'string' && up.captionText.trim() ? up.captionText.trim() : cand.captionText,
          hashtags: typeof up.hashtags === 'string' && up.hashtags.trim() ? up.hashtags.trim() : cand.hashtags,
          viralScore: Number.isFinite(Number(up.viralScore)) ? Math.min(99, Math.max(50, Math.round(Number(up.viralScore)))) : cand.viralScore,
          reason: typeof up.reason === 'string' && up.reason.trim() ? up.reason.trim() : cand.reason,
          engineUsed: `${cand.engineUsed}+${settings.cloudAiProvider}`,
        };
      })
      .sort((a, b) => b.viralScore - a.viralScore);
  }
}
