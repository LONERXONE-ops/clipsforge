import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Palette,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { AppSettings, BinaryStatus, ClipEngineMode, VixenThemePreset } from '../types/cliforge';

interface SettingsPageProps {
  settings: AppSettings | null;
  binaries: BinaryStatus | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onInstallYtDlp: () => Promise<void>;
  onRefreshBinaries: () => Promise<void>;
  installingYtDlp: boolean;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  binaries,
  onSaveSettings,
  onSaveSecrets,
  onInstallYtDlp,
  onRefreshBinaries,
  installingYtDlp,
}) => {
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [slotsText, setSlotsText] = useState('09:00, 14:00, 19:30');
  const [cloudKey, setCloudKey] = useState('');
  const [hfToken, setHfToken] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      setSlotsText(settings.autoScheduleSlots.join(', '));
    }
  }, [settings]);

  if (!form) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSlots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{1,2}:\d{2}$/.test(s));

    await onSaveSettings({
      ...form,
      autoScheduleSlots: parsedSlots.length > 0 ? parsedSlots : ['09:00', '14:00', '19:30'],
    });

    const secrets: Record<string, string> = {};
    if (cloudKey.trim()) secrets.cloudApiKey = cloudKey.trim();
    if (hfToken.trim()) secrets.hfToken = hfToken.trim();
    if (Object.keys(secrets).length > 0) {
      await onSaveSecrets(secrets);
      setCloudKey('');
      setHfToken('');
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handlePickOutputFolder = async () => {
    const dir = await window.cliforge.dialog.pickFolder();
    if (dir) setForm({ ...form, outputDirectory: dir });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 pb-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Engine & Studio Settings</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Configure your Vixen theme, Local Fast vs ClipsAI engine, bundled binaries, and Autopilot rules.
          </p>
        </div>

        <button type="submit" className="vixen-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer">
          <Save className="w-4 h-4" />
          {savedNotice ? 'Saved!' : 'Save Changes'}
        </button>
      </div>

      {/* Cliforge Brand Palette Presets */}
      <div className="vixen-card rounded-2xl p-5 space-y-3.5">
        <h2 className="font-display font-semibold text-base text-white flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#64DBE8]" />
          Cliforge Color Palette (Black Pearl • Turquoise Sea • Flush Orange)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              ['black_pearl', 'Black Pearl (Default)', '#04141E', '#64DBE8', '#FF6D04'],
              ['turquoise_surge', 'Turquoise Sea Focus', '#04141E', '#64DBE8', '#64DBE8'],
              ['obsidian_ember', 'Flush Orange Forge', '#030E16', '#FF6D04', '#FF9442'],
            ] as Array<[VixenThemePreset, string, string, string, string]>
          ).map(([id, label, bg, c1, c2]) => (
            <button
              type="button"
              key={id}
              onClick={() => {
                setForm({ ...form, themePreset: id });
                void onSaveSettings({ themePreset: id });
              }}
              className={`p-3.5 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                form.themePreset === id
                  ? 'bg-[#64DBE8]/10 border-[#FF6D04] text-white'
                  : 'bg-white/[0.02] border-[#64DBE8]/15 text-[#8bb5c1] hover:text-white'
              }`}
            >
              <span
                className="w-9 h-9 rounded-lg shrink-0 border border-white/15 flex items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${bg} 15%, ${c1} 65%, ${c2} 100%)` }}
              />
              <div>
                <div className="text-xs font-semibold">{label}</div>
                <div className="text-[10px] text-[#7ea7b3] font-mono-code">
                  {bg} • {c1} • {c2}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Clipping Engine Configuration */}
      <div className="vixen-card rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-semibold text-base text-white flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[var(--vx-accent)]" />
          Viral Clipping Engine (Local Fast + ClipsAI + Optional Fast Cloud AI)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              ['local_fast', 'Fast Local Engine', 'Instant caption + FFmpeg audio energy peaks. Runs smoothly on 8 GB RAM without a GPU.'],
              ['clipsai_python', 'Local ClipsAI Python', 'Calls the official clipsai repo (WhisperX + ClipFinder + Pyannote). Best with NVIDIA GPU.'],
              ['hybrid_cloud', 'Local + Cloud AI Boost', 'Fast local cuts enhanced with Groq (sub-second), OpenAI, or Gemini viral hook scoring.'],
            ] as Array<[ClipEngineMode, string, string]>
          ).map(([id, label, desc]) => (
            <button
              type="button"
              key={id}
              onClick={() => setForm({ ...form, clipEngine: id })}
              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                form.clipEngine === id
                  ? 'bg-[var(--vx-accent-soft)] border-[var(--vx-accent)] text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-semibold text-white">{label}</div>
              <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{desc}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-white/[0.06]">
          <label className="space-y-1">
            <span className="text-zinc-400">Optional Cloud AI Booster</span>
            <select
              value={form.cloudAiProvider}
              onChange={(e) => setForm({ ...form, cloudAiProvider: e.target.value as AppSettings['cloudAiProvider'] })}
              className="w-full px-3 py-2 rounded-xl bg-[#071D2B] border border-[#64DBE8]/20 text-white"
            >
              <option value="none">None (100% Local)</option>
              <option value="groq">Groq (Fastest — Llama 3.3)</option>
              <option value="openai">OpenAI (GPT-4o mini)</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">Model Name</span>
            <input
              value={form.cloudAiModel}
              onChange={(e) => setForm({ ...form, cloudAiModel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white font-mono-code"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">
              Cloud API Key {form.hasCloudApiKey ? '(Saved)' : ''}
            </span>
            <input
              type="password"
              value={cloudKey}
              onChange={(e) => setCloudKey(e.target.value)}
              placeholder={form.hasCloudApiKey ? '•••••••• (Replace key)' : 'Paste API Key'}
              className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-zinc-400">
              Hugging Face Token (for ClipsAI Pyannote speaker resize) {form.hasHuggingFaceToken ? '(Saved)' : ''}
            </span>
            <input
              type="password"
              value={hfToken}
              onChange={(e) => setHfToken(e.target.value)}
              placeholder={form.hasHuggingFaceToken ? '•••••••• (Saved)' : 'hf_...'}
              className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
            />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-zinc-400">Min Sec</span>
              <input
                type="number"
                value={form.minClipSec}
                onChange={(e) => setForm({ ...form, minClipSec: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Max Sec</span>
              <input
                type="number"
                value={form.maxClipSec}
                onChange={(e) => setForm({ ...form, maxClipSec: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-400">Max Clips</span>
              <input
                type="number"
                value={form.maxClipsPerVideo}
                onChange={(e) => setForm({ ...form, maxClipsPerVideo: Number(e.target.value) })}
                className="w-full px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Bundled Binaries & Environment Health */}
      <div className="vixen-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-semibold text-base text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--vx-accent)]" />
            Bundled Media Binaries & Local Environment
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void onRefreshBinaries()}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs text-zinc-200 cursor-pointer"
            >
              Re-Scan
            </button>
            <button
              type="button"
              onClick={() => void onInstallYtDlp()}
              disabled={installingYtDlp}
              className="vixen-btn-primary px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {installingYtDlp ? 'Downloading yt-dlp...' : binaries?.ytDlpInstalled ? 'Update yt-dlp' : 'Install yt-dlp'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          {[
            { name: 'yt-dlp', ok: binaries?.ytDlpInstalled, detail: binaries?.ytDlpVersion || 'Click Install yt-dlp' },
            { name: 'FFmpeg (Bundled)', ok: binaries?.ffmpegInstalled, detail: binaries?.ffmpegInstalled ? 'Ready' : 'Missing' },
            { name: 'FFprobe (Bundled)', ok: binaries?.ffprobeInstalled, detail: binaries?.ffprobeInstalled ? 'Ready' : 'Missing' },
            { name: 'Python 3', ok: binaries?.pythonInstalled, detail: binaries?.pythonVersion || 'Optional (for ClipsAI)' },
            { name: 'ClipsAI Python Repo', ok: binaries?.clipsAiInstalled, detail: binaries?.clipsAiInstalled ? 'Installed' : 'Using Fast Local Engine' },
            { name: 'NVIDIA CUDA GPU', ok: binaries?.hasNvidiaGpu, detail: binaries?.hasNvidiaGpu ? 'CUDA Ready' : 'CPU / Fast Mode' },
          ].map((b) => (
            <div key={b.name} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3 flex items-start gap-2.5">
              {b.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-white">{b.name}</div>
                <div className="text-[11px] text-zinc-400 truncate">{b.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Autopilot, Schedule & Storage */}
      <div className="vixen-card rounded-2xl p-5 space-y-4 text-xs">
        <h2 className="font-display font-semibold text-base text-white">Autopilot, Scheduler & Storage</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1">
            <span className="text-zinc-400">Daily Auto-Schedule Time Slots (24h, comma separated)</span>
            <input
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              placeholder="09:00, 14:00, 19:30"
              className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white font-mono-code"
            />
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Analytics Auto-Sync Interval (minutes)</span>
            <input
              type="number"
              min={5}
              max={720}
              value={form.analyticsPollIntervalMin}
              onChange={(e) => setForm({ ...form, analyticsPollIntervalMin: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white"
            />
          </label>
        </div>

        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="text-zinc-400">Rendered Clips & Sources Folder</span>
            <input
              value={form.outputDirectory}
              onChange={(e) => setForm({ ...form, outputDirectory: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-zinc-200 font-mono-code"
            />
          </label>
          <button
            type="button"
            onClick={() => void handlePickOutputFolder()}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[var(--vx-accent)]" /> Browse
          </button>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autopilotEnabled}
              onChange={(e) => setForm({ ...form, autopilotEnabled: e.target.checked })}
              className="accent-[var(--vx-accent)] w-4 h-4"
            />
            Enable Watchlist Autopilot Background Poller
          </label>
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.minimizeToTray}
              onChange={(e) => setForm({ ...form, minimizeToTray: e.target.checked })}
              className="accent-[var(--vx-accent)] w-4 h-4"
            />
            Keep running in Windows System Tray when closed (recommended for scheduled posts)
          </label>
        </div>
      </div>
    </form>
  );
};
