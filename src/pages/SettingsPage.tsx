import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  FolderOpen,
  LayoutGrid,
  Moon,
  Save,
  Settings,
  Sliders,
  Sun,
  Wrench,
} from 'lucide-react';
import type { AppSettings, BinaryStatus, CaptionStyle, ClipEngineMode, FramingMode } from '../types/cliforge';
import { InlineErrorCard } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, ToggleSwitch, type DropdownOption } from '../components/SelectDropdown';

interface SettingsPageProps {
  settings: AppSettings | null;
  binaries: BinaryStatus | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onInstallYtDlp: () => Promise<void>;
  onInstallDeno: () => Promise<void>;
  onRefreshBinaries: () => Promise<void>;
  installingYtDlp: boolean;
  installingDeno: boolean;
}

type SettingsSection = 'appearance' | 'engine' | 'binaries' | 'automation';

const SIDEBAR_OPTIONS: Array<DropdownOption<AppSettings['sidebarMode']>> = [
  { value: 'expanded', label: 'Expanded Sidebar', description: 'Full navigation labels & grouped sections' },
  { value: 'rail', label: 'Slim Icon Rail', description: 'Compact icon strip for maximum workspace' },
];

const DENSITY_OPTIONS: Array<DropdownOption<AppSettings['layoutDensity']>> = [
  { value: 'comfortable', label: 'Comfortable Spacing', description: 'Generous breathing room across cards' },
  { value: 'compact', label: 'Compact Spacing', description: 'Tighter grid for smaller laptop screens' },
];

const DEFAULT_FRAMING_OPTIONS: Array<DropdownOption<FramingMode>> = [
  { value: 'smart_vertical', label: 'Smart 9:16 Vertical', description: 'Clean vertical crop with speaker pan' },
  { value: 'split_gaming', label: 'Split-Screen Cam', description: 'Top webcam + wide gameplay bottom' },
  { value: 'blur_pad', label: 'Blurred Cinema Pad', description: 'Full 16:9 frame over blurred 9:16' },
  { value: 'original', label: 'Original 16:9', description: 'Keep native widescreen aspect ratio' },
];

const DEFAULT_CAPTION_OPTIONS: Array<DropdownOption<CaptionStyle>> = [
  { value: 'royal_solid', label: 'Royal Solid', description: 'Bold white text with Royal Blue punch' },
  { value: 'monochrome_bold', label: 'Monochrome Bold', description: 'High-contrast solid black pill captions' },
  { value: 'hormozi_gold', label: 'Hormozi Gold', description: 'Uppercase bold gold typography' },
  { value: 'clean_minimal', label: 'Clean Minimal', description: 'Subtle dark caption bar' },
  { value: 'none', label: 'Off (No Captions)', description: 'Clean export without burned subtitles' },
];

const CLOUD_PROVIDER_OPTIONS: Array<DropdownOption<AppSettings['cloudAiProvider']>> = [
  { value: 'none', label: 'None (100% Local)', description: 'Zero cloud API calls — fastest offline mode' },
  { value: 'groq', label: 'Groq (Llama 3.3)', description: 'Sub-second viral title & hook ranking boost' },
  { value: 'openai', label: 'OpenAI (GPT-4o mini)', description: 'High-accuracy viral title & caption writer' },
  { value: 'gemini', label: 'Google Gemini', description: 'Gemini Flash hook & description enhancer' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  binaries,
  onSaveSettings,
  onSaveSecrets,
  onInstallYtDlp,
  onInstallDeno,
  onRefreshBinaries,
  installingYtDlp,
  installingDeno,
}) => {
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [slotsText, setSlotsText] = useState('09:00, 14:00, 19:30');
  const [dirty, setDirty] = useState(false);
  const [cloudKey, setCloudKey] = useState('');
  const [hfToken, setHfToken] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!settings) return;
    if (!form || !dirty) {
      setForm(settings);
      setSlotsText(settings.autoScheduleSlots.join(', '));
    } else {
      // Keep live sidebar/theme/autopilot toggles in sync without wiping unsaved form edits
      setForm((prev) =>
        prev
          ? {
              ...prev,
              themeMode: settings.themeMode,
              sidebarMode: settings.sidebarMode,
              layoutDensity: settings.layoutDensity,
              showBottomDock: settings.showBottomDock,
              reducedMotion: settings.reducedMotion,
              hasCloudApiKey: settings.hasCloudApiKey,
              hasHuggingFaceToken: settings.hasHuggingFaceToken,
            }
          : settings,
      );
    }
  }, [settings]);

  if (!form) return null;

  const patchForm = (patch: Partial<AppSettings>) => {
    setDirty(true);
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (form.minClipSec < 5 || form.maxClipSec <= form.minClipSec) {
      setValidationError('Max clip duration must be greater than Min clip duration (at least 5 seconds).');
      setSection('engine');
      return;
    }

    const rawSlots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedSlots: string[] = [];
    for (const raw of rawSlots) {
      const m = raw.match(/^(\d{1,2}):(\d{2})$/);
      if (!m) {
        setValidationError(`Invalid time slot "${raw}". Use 24-hour HH:MM format (e.g. 09:00, 14:00, 19:30).`);
        setSection('automation');
        return;
      }
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
        setValidationError(`Time slot "${raw}" is out of range (hours 00–23, minutes 00–59).`);
        setSection('automation');
        return;
      }
      parsedSlots.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    }

    if (parsedSlots.length === 0) {
      setValidationError('Enter at least one valid 24-hour slot such as 09:00, 14:00, 19:30.');
      setSection('automation');
      return;
    }

    await onSaveSettings({ ...form, autoScheduleSlots: parsedSlots });
    setDirty(false);
    setSlotsText(parsedSlots.join(', '));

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
    if (dir) patchForm({ outputDirectory: dir });
  };

  const sectionTabs: Array<{ id: SettingsSection; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'appearance', label: 'Appearance & Layout', icon: LayoutGrid },
    { id: 'engine', label: 'Clipping Engine', icon: Cpu },
    { id: 'binaries', label: 'Media Binaries', icon: Wrench },
    { id: 'automation', label: 'Automation & Storage', icon: Sliders },
  ];

  return (
    <form onSubmit={handleSave} className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap max-w-5xl">
      {/* Page Header */}
      <PageHeader
        eyebrow="Workspace Preferences"
        icon={Settings}
        title="Settings & Customization"
        subtitle="All theme, layout, studio defaults, clipping engine, media binary, and automation controls live here."
        actions={
          <button
            type="submit"
            className="cf-btn-primary h-10 px-5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{savedNotice ? 'Saved!' : 'Save Changes'}</span>
          </button>
        }
      />

      {validationError && (
        <InlineErrorCard
          title="Invalid setting value"
          message={validationError}
          onDismiss={() => setValidationError(null)}
        />
      )}

      {/* Clean Sectioned Navigation Tabs (Zero Wall-of-Settings Clutter) */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--cf-border)] pb-4">
        {sectionTabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`h-10 px-4 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                  : 'cf-btn-secondary'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Appearance & Layout */}
      {section === 'appearance' && (
        <div className="animate-cf-page cf-card rounded-2xl overflow-hidden">
          <PanelHeader
            icon={LayoutGrid}
            title="Appearance, Layout & Studio Defaults"
            subtitle="Customize surface theme, navigation rail, spacing density, dock visibility, and default clip styles"
          />
          <div className="p-6 space-y-6">
          <div>
            <h3 className="text-xs font-bold text-[var(--cf-text)]">Surface Theme</h3>
            <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
              Solid architectural themes with zero glows and zero gradients.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-4">
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, themeMode: 'solid_dark' });
                  void onSaveSettings({ themeMode: 'solid_dark' });
                }}
                className={`p-4 rounded-xl border text-left flex items-center gap-3.5 cursor-pointer transition-colors ${
                  form.themeMode === 'solid_dark'
                    ? 'bg-[#172554] border-[#1d4ed8] text-white'
                    : 'cf-card-interactive'
                }`}
              >
                <span className="w-10 h-10 rounded-xl bg-black border border-[#2d354c] text-white flex items-center justify-center shrink-0">
                  <Moon className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-bold">Solid Black</div>
                  <div className="text-xs opacity-75 mt-0.5">Pure Black • Royal Dark Blue • White</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, themeMode: 'solid_light' });
                  void onSaveSettings({ themeMode: 'solid_light' });
                }}
                className={`p-4 rounded-xl border text-left flex items-center gap-3.5 cursor-pointer transition-colors ${
                  form.themeMode === 'solid_light'
                    ? 'bg-[#172554] border-[#1d4ed8] text-white'
                    : 'cf-card-interactive'
                }`}
              >
                <span className="w-10 h-10 rounded-xl bg-white border border-[#cbd5e1] text-black flex items-center justify-center shrink-0">
                  <Sun className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-bold">Crisp White</div>
                  <div className="text-xs opacity-75 mt-0.5">Black Rail • Pure White Canvas • Royal Blue</div>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[var(--cf-border)]">
            <SelectDropdown
              label="Navigation Rail Mode"
              value={form.sidebarMode}
              options={SIDEBAR_OPTIONS}
              onChange={(val) => {
                setForm({ ...form, sidebarMode: val });
                void onSaveSettings({ sidebarMode: val });
              }}
            />
            <SelectDropdown
              label="Workspace Density"
              value={form.layoutDensity}
              options={DENSITY_OPTIONS}
              onChange={(val) => {
                setForm({ ...form, layoutDensity: val });
                void onSaveSettings({ layoutDensity: val });
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[var(--cf-border)]">
            <SelectDropdown
              label="Default Clip 9:16 Framing"
              value={form.defaultFraming}
              options={DEFAULT_FRAMING_OPTIONS}
              onChange={(val) => {
                setForm({ ...form, defaultFraming: val });
                void onSaveSettings({ defaultFraming: val });
              }}
            />
            <SelectDropdown
              label="Default Burned-In Caption Style"
              value={form.defaultCaptionStyle}
              options={DEFAULT_CAPTION_OPTIONS}
              onChange={(val) => {
                setForm({ ...form, defaultCaptionStyle: val });
                void onSaveSettings({ defaultCaptionStyle: val });
              }}
            />
          </div>

          <div className="space-y-4 pt-5 border-t border-[var(--cf-border)]">
            <ToggleSwitch
              checked={form.showBottomDock}
              onChange={(val) => {
                setForm({ ...form, showBottomDock: val });
                void onSaveSettings({ showBottomDock: val });
              }}
              label="Persistent Bottom Status Dock"
              description="Displays active download/render progress, binary status, and Autopilot switch."
            />
            <ToggleSwitch
              checked={form.reducedMotion}
              onChange={(val) => {
                setForm({ ...form, reducedMotion: val });
                void onSaveSettings({ reducedMotion: val });
              }}
              label="Reduced Motion"
              description="Disables page transitions and live pulsing animations."
            />
          </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Clipping Engine */}
      {section === 'engine' && (
        <div className="animate-cf-page cf-card rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="font-display font-bold text-base text-[var(--cf-text)]">Primary Clipping Engine</h2>
            <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
              Choose between zero-GPU fast local clipping, authentic local ClipsAI Python, or Cloud AI boost.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-4">
              {(
                [
                  ['local_fast', 'Fast Local Engine', 'Caption parsing + FFmpeg audio energy peaks. Runs fast on 8 GB RAM without a GPU.'],
                  ['clipsai_python', 'Local ClipsAI Python', 'Official clipsai repo (WhisperX + ClipFinder + Pyannote). Best on NVIDIA GPU PCs.'],
                  ['hybrid_cloud', 'Local + Cloud AI Boost', 'Fast local detection enhanced by Groq (sub-second), OpenAI, or Gemini hook scoring.'],
                ] as Array<[ClipEngineMode, string, string]>
              ).map(([id, label, desc]) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => patchForm({ clipEngine: id })}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-colors ${
                    form.clipEngine === id
                      ? 'bg-[#172554] border-[#1d4ed8] text-white'
                      : 'cf-card-interactive'
                  }`}
                >
                  <div className="text-xs font-bold">{label}</div>
                  <p className={`text-[11px] mt-1.5 leading-relaxed ${form.clipEngine === id ? 'text-[#bfdbfe]' : 'text-[var(--cf-text-muted)]'}`}>
                    {desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-[var(--cf-border)]">
            <SelectDropdown
              label="Optional Cloud AI Booster"
              value={form.cloudAiProvider}
              options={CLOUD_PROVIDER_OPTIONS}
              onChange={(val) => patchForm({ cloudAiProvider: val })}
            />
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Model Name</div>
              <input
                value={form.cloudAiModel}
                onChange={(e) => patchForm({ cloudAiModel: e.target.value })}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                API Key {form.hasCloudApiKey ? '(Saved)' : ''}
              </div>
              <input
                type="password"
                value={cloudKey}
                onChange={(e) => setCloudKey(e.target.value)}
                placeholder={form.hasCloudApiKey ? '•••••••• (Replace key)' : 'Paste API Key'}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 border-t border-[var(--cf-border)]">
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                Hugging Face Token (ClipsAI Pyannote) {form.hasHuggingFaceToken ? '(Saved)' : ''}
              </div>
              <input
                type="password"
                value={hfToken}
                onChange={(e) => setHfToken(e.target.value)}
                placeholder={form.hasHuggingFaceToken ? '•••••••• (Saved)' : 'hf_...'}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Min Sec</div>
                <input
                  type="number"
                  value={form.minClipSec}
                  onChange={(e) => patchForm({ minClipSec: Number(e.target.value) })}
                  className="cf-input w-full h-10 px-3 rounded-xl text-xs font-mono-code"
                />
              </div>
              <div>
                <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Max Sec</div>
                <input
                  type="number"
                  value={form.maxClipSec}
                  onChange={(e) => patchForm({ maxClipSec: Number(e.target.value) })}
                  className="cf-input w-full h-10 px-3 rounded-xl text-xs font-mono-code"
                />
              </div>
              <div>
                <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Max Clips</div>
                <input
                  type="number"
                  value={form.maxClipsPerVideo}
                  onChange={(e) => patchForm({ maxClipsPerVideo: Number(e.target.value) })}
                  className="cf-input w-full h-10 px-3 rounded-xl text-xs font-mono-code"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Media Binaries */}
      {section === 'binaries' && (
        <div className="animate-cf-page cf-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[var(--cf-text)]">Bundled Media Binaries</h2>
              <p className="text-xs text-[var(--cf-text-muted)] mt-0.5">
                FFmpeg & FFprobe ship bundled inside Cliforge. Keep yt-dlp up to date with 1 click.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void onRefreshBinaries()}
                className="cf-btn-secondary h-9 px-3.5 rounded-xl text-xs cursor-pointer"
              >
                Re-Scan
              </button>
              {binaries && !binaries.jsRuntimeInstalled && (
                <button
                  type="button"
                  onClick={() => void onInstallDeno()}
                  disabled={installingDeno}
                  className="cf-btn-contrast h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{installingDeno ? 'Installing Deno...' : 'Install Deno Runtime'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onInstallYtDlp()}
                disabled={installingYtDlp}
                className="cf-btn-primary h-9 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{installingYtDlp ? 'Downloading...' : binaries?.ytDlpInstalled ? 'Update yt-dlp' : 'Install yt-dlp'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {[
              { name: 'yt-dlp', ok: binaries?.ytDlpInstalled, required: true, detail: binaries?.ytDlpVersion || 'Click Install yt-dlp' },
              {
                name: 'JS Runtime (YouTube)',
                ok: binaries?.jsRuntimeInstalled,
                required: true,
                detail: binaries?.jsRuntimeInstalled
                  ? `${binaries.jsRuntimeName?.toUpperCase()} v${binaries.jsRuntimeVersion || 'ready'}`
                  : 'Click Install Deno Runtime',
              },
              { name: 'FFmpeg (Bundled)', ok: binaries?.ffmpegInstalled, required: true, detail: binaries?.ffmpegInstalled ? 'Ready' : 'Missing' },
              { name: 'FFprobe (Bundled)', ok: binaries?.ffprobeInstalled, required: true, detail: binaries?.ffprobeInstalled ? 'Ready' : 'Missing' },
              { name: 'Python 3', ok: binaries?.pythonInstalled, required: false, detail: binaries?.pythonVersion || 'Optional (ClipsAI)' },
              { name: 'ClipsAI Python', ok: binaries?.clipsAiInstalled, required: false, detail: binaries?.clipsAiInstalled ? 'Installed' : 'Using Local Fast' },
              { name: 'NVIDIA CUDA GPU', ok: binaries?.hasNvidiaGpu, required: false, detail: binaries?.hasNvidiaGpu ? 'CUDA Ready' : 'CPU Mode' },
            ].map((b) => (
              <div
                key={b.name}
                className="rounded-xl bg-[var(--cf-surface-2)] border border-[var(--cf-border)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--cf-text)]">{b.name}</span>
                  <StatusBadge
                    label={b.ok ? 'Ready' : b.required ? 'Action Needed' : 'Optional'}
                    tone={b.ok ? 'success' : b.required ? 'warn' : 'neutral'}
                  />
                </div>
                <div className="text-[11px] font-mono-code text-[var(--cf-text-muted)] truncate">{b.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: Automation & Storage */}
      {section === 'automation' && (
        <div className="animate-cf-page cf-card rounded-2xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                Daily Auto-Schedule Time Slots (24h, comma separated)
              </div>
              <input
                value={slotsText}
                onChange={(e) => {
                  setDirty(true);
                  setSlotsText(e.target.value);
                }}
                placeholder="09:00, 14:00, 19:30"
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                Analytics Auto-Sync Interval (minutes)
              </div>
              <input
                type="number"
                min={5}
                max={720}
                value={form.analyticsPollIntervalMin}
                onChange={(e) => patchForm({ analyticsPollIntervalMin: Number(e.target.value) })}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
              />
            </div>
          </div>

          <div className="flex items-end gap-3 pt-4 border-t border-[var(--cf-border)]">
            <div className="flex-1">
              <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                Rendered Clips & Sources Output Folder
              </div>
              <input
                value={form.outputDirectory}
                onChange={(e) => patchForm({ outputDirectory: e.target.value })}
                className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
              />
            </div>
            <button
              type="button"
              onClick={() => void handlePickOutputFolder()}
              className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer shrink-0"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>Browse</span>
            </button>
          </div>

          <div className="space-y-4 pt-5 border-t border-[var(--cf-border)]">
            <ToggleSwitch
              checked={form.autopilotEnabled}
              onChange={(val) => patchForm({ autopilotEnabled: val })}
              label="Watchlist Autopilot Background Poller"
              description="Automatically checks watchlist channels for new videos and triggers clipping."
            />
            <ToggleSwitch
              checked={form.minimizeToTray}
              onChange={(val) => patchForm({ minimizeToTray: val })}
              label="Keep Running in Windows System Tray"
              description="Allows scheduled posts and analytics polling to run quietly when the window is closed."
            />
          </div>
        </div>
      )}
    </form>
  );
};
