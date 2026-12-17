import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  LayoutGrid,
  Moon,
  Save,
  Sun,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { AppSettings, BinaryStatus, ClipEngineMode } from '../types/cliforge';
import { InlineErrorCard } from '../components/FeedbackUI';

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
  const [validationError, setValidationError] = useState<string | null>(null);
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
    setValidationError(null);

    if (form.minClipSec < 5 || form.maxClipSec <= form.minClipSec) {
      setValidationError('Max clip duration must be greater than Min clip duration (at least 5s).');
      return;
    }

    const parsedSlots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{1,2}:\d{2}$/.test(s));

    if (parsedSlots.length === 0) {
      setValidationError('Provide at least one valid 24-hour posting time slot (e.g., 09:00, 14:00, 19:30).');
      return;
    }

    await onSaveSettings({
      ...form,
      autoScheduleSlots: parsedSlots,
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
    <form onSubmit={handleSave} className="animate-cf-page flex flex-col cf-section-gap pb-8 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--cf-text)]">Settings</h1>
          <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
            Layout preferences, clipping engines, media binaries, and autopilot scheduling.
          </p>
        </div>

        <button type="submit" className="cf-btn-primary px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer">
          <Save className="w-4 h-4" />
          {savedNotice ? 'Saved!' : 'Save Changes'}
        </button>
      </div>

      {validationError && (
        <InlineErrorCard
          title="Please check your settings"
          message={validationError}
          onDismiss={() => setValidationError(null)}
        />
      )}

      {/* Appearance & Layout Controls */}
      <div className="cf-card rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[#2563eb]" />
          Appearance & Layout Controls
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <span className="font-semibold text-[var(--cf-text-2)]">Surface Theme (Solid Colors)</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, themeMode: 'solid_dark' });
                  void onSaveSettings({ themeMode: 'solid_dark' });
                }}
                className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                  form.themeMode === 'solid_dark'
                    ? 'bg-[#172554] border-[#1d4ed8] text-white'
                    : 'cf-btn-secondary'
                }`}
              >
                <Moon className="w-4 h-4 shrink-0" />
                <div>
                  <div className="font-bold">Solid Black</div>
                  <div className="text-[10px] opacity-75">Black • Royal Blue</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, themeMode: 'solid_light' });
                  void onSaveSettings({ themeMode: 'solid_light' });
                }}
                className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                  form.themeMode === 'solid_light'
                    ? 'bg-[#172554] border-[#1d4ed8] text-white'
                    : 'cf-btn-secondary'
                }`}
              >
                <Sun className="w-4 h-4 shrink-0" />
                <div>
                  <div className="font-bold">Crisp White</div>
                  <div className="text-[10px] opacity-75">Black Rail • White</div>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <span className="font-semibold text-[var(--cf-text-2)]">Navigation & Density</span>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.sidebarMode}
                onChange={(e) => {
                  const val = e.target.value as AppSettings['sidebarMode'];
                  setForm({ ...form, sidebarMode: val });
                  void onSaveSettings({ sidebarMode: val });
                }}
                className="cf-input px-3 py-2.5 rounded-xl"
              >
                <option value="expanded">Expanded Sidebar</option>
                <option value="rail">Slim Icon Rail</option>
              </select>
              <select
                value={form.layoutDensity}
                onChange={(e) => {
                  const val = e.target.value as AppSettings['layoutDensity'];
                  setForm({ ...form, layoutDensity: val });
                  void onSaveSettings({ layoutDensity: val });
                }}
                className="cf-input px-3 py-2.5 rounded-xl"
              >
                <option value="comfortable">Comfortable Spacing</option>
                <option value="compact">Compact Spacing</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 border-t border-[var(--cf-border)] text-xs text-[var(--cf-text-2)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.showBottomDock}
              onChange={(e) => {
                setForm({ ...form, showBottomDock: e.target.checked });
                void onSaveSettings({ showBottomDock: e.target.checked });
              }}
              className="accent-[#1d4ed8] w-4 h-4"
            />
            Show Persistent Bottom Status Dock
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.reducedMotion}
              onChange={(e) => {
                setForm({ ...form, reducedMotion: e.target.checked });
                void onSaveSettings({ reducedMotion: e.target.checked });
              }}
              className="accent-[#1d4ed8] w-4 h-4"
            />
            Reduced UI Motion
          </label>
        </div>
      </div>

      {/* Clipping Engine */}
      <div className="cf-card rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#2563eb]" />
          Viral Clipping Engine
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              ['local_fast', 'Fast Local Engine', 'Caption parsing + FFmpeg audio energy peaks. Runs fast on 8 GB RAM without a GPU.'],
              ['clipsai_python', 'Local ClipsAI Python', 'Official clipsai repo (WhisperX + ClipFinder + Pyannote). Best on NVIDIA GPU PCs.'],
              ['hybrid_cloud', 'Local + Cloud AI Boost', 'Fast local cuts enhanced by Groq (sub-second), OpenAI, or Gemini viral hook scoring.'],
            ] as Array<[ClipEngineMode, string, string]>
          ).map(([id, label, desc]) => (
            <button
              type="button"
              key={id}
              onClick={() => setForm({ ...form, clipEngine: id })}
              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                form.clipEngine === id
                  ? 'bg-[#172554] border-[#1d4ed8] text-white'
                  : 'cf-card-interactive'
              }`}
            >
              <div className={`text-xs font-bold ${form.clipEngine === id ? 'text-white' : 'text-[var(--cf-text)]'}`}>
                {label}
              </div>
              <p className={`text-[11px] mt-1 leading-relaxed ${form.clipEngine === id ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                {desc}
              </p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-[var(--cf-border)]">
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">Cloud AI Booster</span>
            <select
              value={form.cloudAiProvider}
              onChange={(e) => setForm({ ...form, cloudAiProvider: e.target.value as AppSettings['cloudAiProvider'] })}
              className="cf-input w-full px-3 py-2 rounded-xl"
            >
              <option value="none">None (100% Local)</option>
              <option value="groq">Groq (Fastest — Llama 3.3)</option>
              <option value="openai">OpenAI (GPT-4o mini)</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">Model Name</span>
            <input
              value={form.cloudAiModel}
              onChange={(e) => setForm({ ...form, cloudAiModel: e.target.value })}
              className="cf-input w-full px-3 py-2 rounded-xl font-mono-code"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">API Key {form.hasCloudApiKey ? '(Saved)' : ''}</span>
            <input
              type="password"
              value={cloudKey}
              onChange={(e) => setCloudKey(e.target.value)}
              placeholder={form.hasCloudApiKey ? '•••••••• (Replace key)' : 'Paste API Key'}
              className="cf-input w-full px-3 py-2 rounded-xl"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">
              Hugging Face Token (ClipsAI Pyannote) {form.hasHuggingFaceToken ? '(Saved)' : ''}
            </span>
            <input
              type="password"
              value={hfToken}
              onChange={(e) => setHfToken(e.target.value)}
              placeholder={form.hasHuggingFaceToken ? '•••••••• (Saved)' : 'hf_...'}
              className="cf-input w-full px-3 py-2 rounded-xl"
            />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Min Sec</span>
              <input
                type="number"
                value={form.minClipSec}
                onChange={(e) => setForm({ ...form, minClipSec: Number(e.target.value) })}
                className="cf-input w-full px-2.5 py-2 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Max Sec</span>
              <input
                type="number"
                value={form.maxClipSec}
                onChange={(e) => setForm({ ...form, maxClipSec: Number(e.target.value) })}
                className="cf-input w-full px-2.5 py-2 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--cf-text-muted)]">Max Clips</span>
              <input
                type="number"
                value={form.maxClipsPerVideo}
                onChange={(e) => setForm({ ...form, maxClipsPerVideo: Number(e.target.value) })}
                className="cf-input w-full px-2.5 py-2 rounded-xl"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Bundled Binaries */}
      <div className="cf-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-base text-[var(--cf-text)] flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#2563eb]" />
            Media Binaries & Environment
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void onRefreshBinaries()}
              className="cf-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
            >
              Re-Scan
            </button>
            <button
              type="button"
              onClick={() => void onInstallYtDlp()}
              disabled={installingYtDlp}
              className="cf-btn-primary px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {installingYtDlp ? 'Downloading...' : binaries?.ytDlpInstalled ? 'Update yt-dlp' : 'Install yt-dlp'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          {[
            { name: 'yt-dlp', ok: binaries?.ytDlpInstalled, detail: binaries?.ytDlpVersion || 'Click Install yt-dlp' },
            { name: 'FFmpeg (Bundled)', ok: binaries?.ffmpegInstalled, detail: binaries?.ffmpegInstalled ? 'Ready' : 'Missing' },
            { name: 'FFprobe (Bundled)', ok: binaries?.ffprobeInstalled, detail: binaries?.ffprobeInstalled ? 'Ready' : 'Missing' },
            { name: 'Python 3', ok: binaries?.pythonInstalled, detail: binaries?.pythonVersion || 'Optional (ClipsAI)' },
            { name: 'ClipsAI Python', ok: binaries?.clipsAiInstalled, detail: binaries?.clipsAiInstalled ? 'Installed' : 'Using Local Fast' },
            { name: 'NVIDIA CUDA', ok: binaries?.hasNvidiaGpu, detail: binaries?.hasNvidiaGpu ? 'CUDA Ready' : 'CPU Mode' },
          ].map((b) => (
            <div key={b.name} className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-3 flex items-start gap-2.5">
              {b.ok ? (
                <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-[var(--cf-text-muted)] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-bold text-[var(--cf-text)]">{b.name}</div>
                <div className="text-[11px] text-[var(--cf-text-muted)] truncate">{b.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Autopilot & Storage */}
      <div className="cf-card rounded-2xl p-5 space-y-4 text-xs">
        <h2 className="font-display font-bold text-base text-[var(--cf-text)]">Autopilot, Schedule & Storage</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">Daily Posting Slots (24h, comma separated)</span>
            <input
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              placeholder="09:00, 14:00, 19:30"
              className="cf-input w-full px-3.5 py-2 rounded-xl font-mono-code"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--cf-text-muted)]">Analytics Poll Interval (minutes)</span>
            <input
              type="number"
              min={5}
              max={720}
              value={form.analyticsPollIntervalMin}
              onChange={(e) => setForm({ ...form, analyticsPollIntervalMin: Number(e.target.value) })}
              className="cf-input w-full px-3.5 py-2 rounded-xl"
            />
          </label>
        </div>

        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="text-[var(--cf-text-muted)]">Output Folder (Sources & Clips)</span>
            <input
              value={form.outputDirectory}
              onChange={(e) => setForm({ ...form, outputDirectory: e.target.value })}
              className="cf-input w-full px-3.5 py-2 rounded-xl font-mono-code"
            />
          </label>
          <button
            type="button"
            onClick={() => void handlePickOutputFolder()}
            className="cf-btn-secondary px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" /> Browse
          </button>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-[var(--cf-text-2)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autopilotEnabled}
              onChange={(e) => setForm({ ...form, autopilotEnabled: e.target.checked })}
              className="accent-[#1d4ed8] w-4 h-4"
            />
            Enable Watchlist Autopilot Poller
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.minimizeToTray}
              onChange={(e) => setForm({ ...form, minimizeToTray: e.target.checked })}
              className="accent-[#1d4ed8] w-4 h-4"
            />
            Minimize to Windows System Tray on close
          </label>
        </div>
      </div>
    </form>
  );
};
