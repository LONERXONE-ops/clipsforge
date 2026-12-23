import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  FolderSearch,
  HardDrive,
  LayoutGrid,
  Loader2,
  Moon,
  RefreshCw,
  Save,
  Settings,
  Sliders,
  Sun,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { AppSettings, BinaryStatus, CaptionStyle, ClipEngineMode, FramingMode, StorageSummary } from '../types/cliforge';
import { InlineErrorCard } from '../components/FeedbackUI';
import { PageHeader, PanelHeader } from '../components/SectionHeader';
import { SelectDropdown, StatusBadge, ToggleSwitch, type DropdownOption } from '../components/SelectDropdown';

export type SettingsSection = 'appearance' | 'engine' | 'automation' | 'binaries';

interface SettingsPageProps {
  settings: AppSettings | null;
  binaries: BinaryStatus | null;
  initialSection?: SettingsSection | null;
  onConsumeInitialSection?: () => void;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: Record<string, string>) => Promise<void>;
  onInstallYtDlp: (force?: boolean) => Promise<void>;
  onCheckYtDlpUpdate: () => Promise<void>;
  onInstallDeno: () => Promise<void>;
  onLocateYtDlp: () => Promise<void>;
  onRefreshBinaries: () => Promise<void>;
  installingYtDlp: boolean;
  checkingYtDlpUpdate: boolean;
  installingDeno: boolean;
  binaryDownloadProgress: { id: string; pct: number; message: string } | null;
  binaryError: string | null;
  onDismissBinaryError: () => void;
}

const SIDEBAR_OPTIONS: Array<DropdownOption<AppSettings['sidebarMode']>> = [
  { value: 'expanded', label: 'Expanded Side Dock', description: 'Full navigation labels & grouped sections' },
  { value: 'rail', label: 'Slim Icon Rail', description: 'Compact 68px icon strip for maximum workspace' },
];

const DENSITY_OPTIONS: Array<DropdownOption<AppSettings['layoutDensity']>> = [
  { value: 'comfortable', label: 'Comfortable Spacing', description: 'Generous breathing room across cards' },
  { value: 'compact', label: 'Compact Spacing', description: 'Tighter layout for smaller laptop screens' },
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
  initialSection,
  onConsumeInitialSection,
  onSaveSettings,
  onSaveSecrets,
  onInstallYtDlp,
  onCheckYtDlpUpdate,
  onInstallDeno,
  onLocateYtDlp,
  onRefreshBinaries,
  installingYtDlp,
  checkingYtDlpUpdate,
  installingDeno,
  binaryDownloadProgress,
  binaryError,
  onDismissBinaryError,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection ?? 'appearance');
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [slotsText, setSlotsText] = useState('09:00, 14:00, 19:30');
  const [dirty, setDirty] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [cloudKey, setCloudKey] = useState('');
  const [hfToken, setHfToken] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [storageSummary, setStorageSummary] = useState<StorageSummary | null>(null);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  useEffect(() => {
    if (section === 'automation') {
      void window.cliforge.storage.summary().then(setStorageSummary).catch(() => {});
    }
  }, [section]);

  const formatStorageSize = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  };

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
      onConsumeInitialSection?.();
    }
  }, [initialSection, onConsumeInitialSection]);

  useEffect(() => {
    if (!settings) return;
    if (!form || !dirty) {
      setForm(settings);
      setSlotsText(settings.autoScheduleSlots.join(', '));
    } else {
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

  const handleRescan = async () => {
    setRescanning(true);
    try {
      await onRefreshBinaries();
    } finally {
      setRescanning(false);
    }
  };

  const issueCount = binaries?.issues?.length ?? 0;
  const isFormSection = section === 'engine' || section === 'automation';

  const sectionTabs: Array<{
    id: SettingsSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'appearance', label: 'Appearance', icon: LayoutGrid },
    { id: 'engine', label: 'Clipping & AI', icon: Cpu },
    { id: 'automation', label: 'Automation & Storage', icon: Sliders },
    { id: 'binaries', label: 'System & Binaries', icon: Wrench, badge: issueCount > 0 ? issueCount : undefined },
  ];

  const ytDlpUpToDate = Boolean(
    binaries?.ytDlpInstalled &&
      binaries.ytDlpLatestVersion &&
      !binaries.ytDlpUpdateAvailable,
  );

  // Context-aware header actions: Save Changes ONLY appears on form-based customization tabs!
  const headerActions =
    section === 'binaries' ? (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleRescan()}
          disabled={rescanning || installingYtDlp}
          className="cf-btn-secondary h-9 px-3.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${rescanning ? 'animate-spin text-[#2563eb]' : ''}`} />
          <span>{rescanning ? 'Scanning...' : 'Re-Scan'}</span>
        </button>
        {!binaries?.ytDlpInstalled || binaries.ytDlpUpdateAvailable ? (
          <button
            type="button"
            onClick={() => void onInstallYtDlp(false)}
            disabled={installingYtDlp || installingDeno}
            className="cf-btn-primary h-9 px-4 rounded-lg text-xs flex items-center gap-2 cursor-pointer"
          >
            {installingYtDlp ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {installingYtDlp
                ? `Downloading${binaryDownloadProgress?.id === 'ytdlp' ? ` ${binaryDownloadProgress.pct}%` : '...'}`
                : binaries?.ytDlpUpdateAvailable
                  ? `Update yt-dlp → ${binaries.ytDlpLatestVersion}`
                  : 'Install yt-dlp'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onCheckYtDlpUpdate()}
            disabled={checkingYtDlpUpdate || installingYtDlp || installingDeno}
            className="cf-btn-secondary h-9 px-3.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer"
          >
            {checkingYtDlpUpdate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb] shrink-0" />
            ) : (
              <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${ytDlpUpToDate ? 'text-[#16a34a]' : 'text-[var(--cf-text-muted)]'}`} />
            )}
            <span>{checkingYtDlpUpdate ? 'Checking...' : ytDlpUpToDate ? 'yt-dlp Up to Date' : 'Check yt-dlp Update'}</span>
          </button>
        )}
      </div>
    ) : isFormSection ? (
      <button
        type="submit"
        className="cf-btn-primary h-9 px-4 rounded-lg text-xs flex items-center gap-2 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5 shrink-0" />
        <span>{savedNotice ? 'Saved' : dirty ? 'Save Changes *' : 'Save Changes'}</span>
      </button>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code text-[var(--cf-text-muted)] px-3 py-1.5 rounded-lg bg-[var(--cf-surface-2)] border border-[var(--cf-border)]">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
        <span>Changes apply immediately</span>
      </span>
    );

  const coreTools = [
    {
      key: 'ytdlp',
      name: 'yt-dlp',
      role: 'Downloads YouTube & Twitch videos and syncs public channel metrics.',
      ok: Boolean(binaries?.ytDlpInstalled),
      statusLabel: binaries?.ytDlpInstalled
        ? ytDlpUpToDate
          ? `${binaries.ytDlpVersion || 'Ready'} • Up to date`
          : binaries.ytDlpUpdateAvailable
            ? `${binaries.ytDlpVersion} → ${binaries.ytDlpLatestVersion}`
            : binaries.ytDlpVersion || 'Ready'
        : 'Missing',
      tone: (!binaries?.ytDlpInstalled
        ? 'warn'
        : binaries.ytDlpUpdateAvailable
          ? 'royal'
          : 'success') as 'success' | 'warn' | 'danger' | 'royal' | 'neutral',
      meta: binaries?.ytDlpInstalled
        ? `${binaries.ytDlpSource === 'managed' ? 'Cliforge Managed' : 'System PATH'} • ${binaries.ytDlpPath}`
        : binaries?.ytDlpNote || 'Not installed yet — click Install yt-dlp or Locate existing .exe',
      action: (
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onLocateYtDlp()}
            disabled={installingYtDlp}
            className="cf-btn-secondary h-8 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
            title="Select an already-downloaded yt-dlp.exe from your PC"
          >
            <FolderSearch className="w-3.5 h-3.5 shrink-0" />
            <span>Locate .exe</span>
          </button>
          {!binaries?.ytDlpInstalled ? (
            <button
              type="button"
              onClick={() => void onInstallYtDlp(false)}
              disabled={installingYtDlp || installingDeno}
              className="cf-btn-primary h-8 px-3 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              {installingYtDlp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{installingYtDlp ? 'Installing...' : 'Install'}</span>
            </button>
          ) : binaries.ytDlpUpdateAvailable ? (
            <button
              type="button"
              onClick={() => void onInstallYtDlp(false)}
              disabled={installingYtDlp || installingDeno}
              className="cf-btn-primary h-8 px-3 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              {installingYtDlp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{installingYtDlp ? 'Updating...' : `Update to ${binaries.ytDlpLatestVersion}`}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onCheckYtDlpUpdate()}
              disabled={checkingYtDlpUpdate || installingYtDlp || installingDeno}
              className="cf-btn-secondary h-8 px-3 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
              title="Checks GitHub Releases for a newer yt-dlp version without re-downloading"
            >
              {checkingYtDlpUpdate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb]" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{checkingYtDlpUpdate ? 'Checking...' : 'Check Update'}</span>
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'jsruntime',
      name: 'JavaScript Runtime',
      role: 'Required by modern yt-dlp to solve YouTube video stream signatures.',
      ok: Boolean(binaries?.jsRuntimeInstalled),
      statusLabel: binaries?.jsRuntimeInstalled
        ? `${binaries.jsRuntimeName?.toUpperCase()} v${binaries.jsRuntimeVersion || 'ready'}`
        : 'Action Needed',
      tone: (binaries?.jsRuntimeInstalled ? 'success' : 'warn') as 'success' | 'warn' | 'danger' | 'neutral',
      meta: binaries?.jsRuntimePath || 'No Deno, Node.js, or Bun detected in PATH.',
      action: !binaries?.jsRuntimeInstalled ? (
        <button
          type="button"
          onClick={() => void onInstallDeno()}
          disabled={installingDeno || installingYtDlp}
          className="cf-btn-primary h-8 px-3 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {installingDeno ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>{installingDeno ? 'Installing...' : 'Install Deno'}</span>
        </button>
      ) : null,
    },
    {
      key: 'ffmpeg',
      name: 'FFmpeg',
      role: 'Cuts clips, crops 9:16 vertical layouts, and burns styled captions.',
      ok: Boolean(binaries?.ffmpegInstalled),
      statusLabel: binaries?.ffmpegInstalled ? 'Bundled Ready' : 'Missing',
      tone: (binaries?.ffmpegInstalled ? 'success' : 'danger') as 'success' | 'warn' | 'danger' | 'neutral',
      meta: binaries?.ffmpegPath || 'Bundled inside Cliforge',
      action: null,
    },
    {
      key: 'ffprobe',
      name: 'FFprobe',
      role: 'Reads local video duration, resolution, and audio streams.',
      ok: Boolean(binaries?.ffprobeInstalled),
      statusLabel: binaries?.ffprobeInstalled ? 'Bundled Ready' : 'Missing',
      tone: (binaries?.ffprobeInstalled ? 'success' : 'danger') as 'success' | 'warn' | 'danger' | 'neutral',
      meta: binaries?.ffprobePath || 'Bundled inside Cliforge',
      action: null,
    },
  ];

  const optionalTools = [
    {
      key: 'python',
      name: 'Python 3',
      role: 'Optional — only needed if you switch from Fast Local Engine to Local ClipsAI Python.',
      statusLabel: binaries?.pythonInstalled ? `v${binaries.pythonVersion || 'Ready'}` : 'Not Installed',
      tone: (binaries?.pythonInstalled ? 'success' : 'neutral') as 'success' | 'neutral',
    },
    {
      key: 'clipsai',
      name: 'ClipsAI Python Package',
      role: 'Optional WhisperX + ClipFinder local AI bridge (requires Python 3).',
      statusLabel: binaries?.clipsAiInstalled ? 'Installed' : 'Using Fast Local',
      tone: (binaries?.clipsAiInstalled ? 'success' : 'neutral') as 'success' | 'neutral',
    },
    {
      key: 'gpu',
      name: 'NVIDIA CUDA GPU',
      role: 'Optional hardware detection for accelerated local AI inference.',
      statusLabel: binaries?.hasNvidiaGpu ? 'CUDA Ready' : 'CPU Mode',
      tone: (binaries?.hasNvidiaGpu ? 'success' : 'neutral') as 'success' | 'neutral',
    },
  ];

  return (
    <form onSubmit={handleSave} className="animate-cf-page cf-page-wrap flex flex-col cf-section-gap max-w-5xl">
      {/* Page Header with Context-Aware Actions */}
      <PageHeader
        eyebrow="Workspace Preferences"
        icon={Settings}
        title="Settings & System"
        subtitle="Organized preferences for workspace appearance, clipping engine defaults, automation, and core media binaries."
        actions={headerActions}
      />

      {validationError && (
        <InlineErrorCard
          title="Invalid setting value"
          message={validationError}
          onDismiss={() => setValidationError(null)}
        />
      )}

      {/* Clean Architectural Underline Category Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--cf-border)]">
        {sectionTabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`relative h-10 px-4 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors -mb-px border-b-2 ${
                active
                  ? 'border-[#1d4ed8] text-[var(--cf-text)]'
                  : 'border-transparent text-[var(--cf-text-muted)] hover:text-[var(--cf-text)]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#2563eb]' : ''}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-[#d97706] text-white font-mono-code text-[10px] font-bold leading-none">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* CATEGORY 1: Appearance (Live Auto-Saved) */}
      {section === 'appearance' && (
        <div className="animate-cf-page space-y-5">
          {/* Theme */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={LayoutGrid}
              title="Color Theme"
              subtitle="Solid architectural surfaces with zero glows and zero gradients"
            />
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                <span className="w-10 h-10 rounded-lg bg-black border border-[#2d354c] text-white flex items-center justify-center shrink-0">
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
                <span className="w-10 h-10 rounded-lg bg-white border border-[#cbd5e1] text-black flex items-center justify-center shrink-0">
                  <Sun className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-bold">Crisp White</div>
                  <div className="text-xs opacity-75 mt-0.5">Black Dock • Pure White Canvas • Royal Blue</div>
                </div>
              </button>
            </div>
          </div>

          {/* Layout & Interface Chrome */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Sliders}
              title="Layout & Interface Chrome"
              subtitle="Navigation rail width, spacing density, bottom bar, and animations"
            />
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectDropdown
                  label="Side Dock Mode (Shortcut: Ctrl+B)"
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

              <div className="space-y-4 pt-5 border-t border-[var(--cf-border)]">
                <ToggleSwitch
                  checked={form.showBottomDock}
                  onChange={(val) => {
                    setForm({ ...form, showBottomDock: val });
                    void onSaveSettings({ showBottomDock: val });
                  }}
                  label="Persistent Bottom Status Dock"
                  description="Shows active download/render progress, binary health, and the Autopilot toggle."
                />
                <ToggleSwitch
                  checked={form.reducedMotion}
                  onChange={(val) => {
                    setForm({ ...form, reducedMotion: val });
                    void onSaveSettings({ reducedMotion: val });
                  }}
                  label="Reduced Motion"
                  description="Disables page transitions, spring animations, and live pulsing dots."
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY 2: Clipping & AI (Form Section — Save Changes) */}
      {section === 'engine' && (
        <div className="animate-cf-page space-y-5">
          {/* Studio Defaults */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Sliders}
              title="Default Clip Framing & Captions"
              subtitle="Applied automatically to newly detected clips and manual cuts"
            />
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectDropdown
                label="Default 9:16 Framing Layout"
                value={form.defaultFraming}
                options={DEFAULT_FRAMING_OPTIONS}
                onChange={(val) => patchForm({ defaultFraming: val })}
              />
              <SelectDropdown
                label="Default Burned-In Caption Style"
                value={form.defaultCaptionStyle}
                options={DEFAULT_CAPTION_OPTIONS}
                onChange={(val) => patchForm({ defaultCaptionStyle: val })}
              />
            </div>
          </div>

          {/* Clipping Engine */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Cpu}
              title="Detection Engine & AI Booster"
              subtitle="Choose between zero-GPU fast local clipping, authentic ClipsAI Python, or optional Cloud AI hook ranking"
            />
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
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

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5 border-t border-[var(--cf-border)]">
                <SelectDropdown
                  label="Cloud AI Booster"
                  value={form.cloudAiProvider}
                  options={CLOUD_PROVIDER_OPTIONS}
                  onChange={(val) => patchForm({ cloudAiProvider: val })}
                />
                <div>
                  <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Model Name</div>
                  <input
                    value={form.cloudAiModel}
                    onChange={(e) => patchForm({ cloudAiModel: e.target.value })}
                    className="cf-input w-full h-10 px-3.5 rounded-lg text-xs font-mono-code"
                  />
                </div>
                <div>
                  <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                    API Key {form.hasCloudApiKey ? '(Saved)' : ''}
                  </div>
                  <input
                    type="password"
                    value={cloudKey}
                    onChange={(e) => {
                      setDirty(true);
                      setCloudKey(e.target.value);
                    }}
                    placeholder={form.hasCloudApiKey ? '•••••••• (Replace key)' : 'Paste API Key'}
                    className="cf-input w-full h-10 px-3.5 rounded-lg text-xs"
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
                    onChange={(e) => {
                      setDirty(true);
                      setHfToken(e.target.value);
                    }}
                    placeholder={form.hasHuggingFaceToken ? '•••••••• (Saved)' : 'hf_...'}
                    className="cf-input w-full h-10 px-3.5 rounded-lg text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Min Sec</div>
                    <input
                      type="number"
                      value={form.minClipSec}
                      onChange={(e) => patchForm({ minClipSec: Number(e.target.value) })}
                      className="cf-input w-full h-10 px-3 rounded-lg text-xs font-mono-code"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Max Sec</div>
                    <input
                      type="number"
                      value={form.maxClipSec}
                      onChange={(e) => patchForm({ maxClipSec: Number(e.target.value) })}
                      className="cf-input w-full h-10 px-3 rounded-lg text-xs font-mono-code"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">Max Clips</div>
                    <input
                      type="number"
                      value={form.maxClipsPerVideo}
                      onChange={(e) => patchForm({ maxClipsPerVideo: Number(e.target.value) })}
                      className="cf-input w-full h-10 px-3 rounded-lg text-xs font-mono-code"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY 3: Automation & Storage (Form Section — Save Changes) */}
      {section === 'automation' && (
        <div className="animate-cf-page space-y-5">
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Sliders}
              title="Scheduling & Polling"
              subtitle="Configure daily peak auto-schedule slots and analytics sync cadence"
            />
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                    Daily Auto-Schedule Time Slots (24h)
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
                    Autopilot Min Viral Score (40–95)
                  </div>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={form.autopilotMinViralScore ?? 65}
                    onChange={(e) => patchForm({ autopilotMinViralScore: Number(e.target.value) })}
                    className="cf-input w-full h-10 px-3.5 rounded-xl text-xs font-mono-code"
                  />
                </div>
                <div>
                  <div className="text-xs font-medium text-[var(--cf-text-muted)] mb-1.5">
                    Analytics Auto-Sync Interval (min)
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
          </div>

          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={HardDrive}
              title="Local Storage & Disk Hygiene"
              subtitle="Deleting sources or clips in Cliforge now automatically removes their managed files from disk"
              actions={
                <button
                  type="button"
                  onClick={() => void window.cliforge.storage.openOutputDir()}
                  className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Open Folder</span>
                </button>
              }
            />
            <div className="p-6 space-y-5">
              <div className="flex items-center gap-3">
                <input
                  value={form.outputDirectory}
                  onChange={(e) => patchForm({ outputDirectory: e.target.value })}
                  className="cf-input flex-1 h-10 px-3.5 rounded-xl text-xs font-mono-code"
                />
                <button
                  type="button"
                  onClick={() => void handlePickOutputFolder()}
                  className="cf-btn-secondary h-10 px-4 rounded-xl text-xs flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-4 h-4 shrink-0" />
                  <span>Browse</span>
                </button>
              </div>

              {storageSummary && (
                <div className="space-y-3 pt-4 border-t border-[var(--cf-border)]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--cf-border)] rounded-xl bg-[var(--cf-surface-2)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cf-border)] overflow-hidden">
                    <div className="p-3.5">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">Sources Folder</div>
                      <div className="font-mono-code text-base font-bold text-[var(--cf-text)] mt-1">
                        {formatStorageSize(storageSummary.sourcesBytes)}
                      </div>
                      <div className="text-[11px] text-[var(--cf-text-muted)]">
                        {storageSummary.sourcesCount} item{storageSummary.sourcesCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">Clips Folder</div>
                      <div className="font-mono-code text-base font-bold text-[var(--cf-text)] mt-1">
                        {formatStorageSize(storageSummary.clipsBytes)}
                      </div>
                      <div className="text-[11px] text-[var(--cf-text-muted)]">
                        {storageSummary.clipsCount} file{storageSummary.clipsCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="p-3.5">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--cf-text-muted)]">Orphaned Leftovers</div>
                      <div className={`font-mono-code text-base font-bold mt-1 ${storageSummary.orphanCount > 0 ? 'text-[#f59e0b]' : 'text-[#22c55e]'}`}>
                        {formatStorageSize(storageSummary.orphanBytes)}
                      </div>
                      <div className="text-[11px] text-[var(--cf-text-muted)]">
                        {storageSummary.orphanCount} unused item{storageSummary.orphanCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[var(--cf-text-muted)]">
                      {storageNotice
                        ? storageNotice
                        : storageSummary.orphanCount > 0
                          ? `Found ${storageSummary.orphanCount} old unreferenced file/folder(s) from previous versions safe to remove.`
                          : 'Your Cliforge storage folder is clean — zero orphaned leftovers.'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void window.cliforge.storage.summary().then(setStorageSummary)}
                        className="cf-btn-secondary h-8 px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Rescan</span>
                      </button>
                      <button
                        type="button"
                        disabled={cleaningOrphans || storageSummary.orphanCount === 0}
                        onClick={async () => {
                          setCleaningOrphans(true);
                          setStorageNotice(null);
                          try {
                            const res = await window.cliforge.storage.cleanOrphans();
                            setStorageSummary(res.summary);
                            setStorageNotice(
                              res.removedCount > 0
                                ? `Removed ${res.removedCount} orphaned item(s) and freed ${formatStorageSize(res.freedBytes)}.`
                                : 'Nothing to clean.',
                            );
                          } finally {
                            setCleaningOrphans(false);
                          }
                        }}
                        className="cf-btn-primary h-8 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        {cleaningOrphans ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        <span>Clean Orphaned Files</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY 4: System & Binaries (NO Save Changes button — Direct Diagnostic & Fix Actions) */}
      {section === 'binaries' && (
        <div className="animate-cf-page space-y-5">
          {/* Live Binary Download Progress Bar */}
          {binaryDownloadProgress && (
            <div className="cf-card rounded-2xl p-5 border-[#1d4ed8] space-y-2.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-[var(--cf-text)] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#2563eb] shrink-0" />
                  <span>{binaryDownloadProgress.message}</span>
                </span>
                <span className="font-mono-code font-bold text-[#2563eb]">{binaryDownloadProgress.pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--cf-surface-2)] overflow-hidden">
                <div
                  className="h-full cf-progress-active transition-all duration-150"
                  style={{ width: `${Math.max(4, binaryDownloadProgress.pct)}%` }}
                />
              </div>
            </div>
          )}

          {/* Download Error Banner (if install failed) */}
          {binaryError && (
            <InlineErrorCard
              title="Binary installation could not complete"
              message={binaryError}
              actionLabel="Locate yt-dlp.exe Manually"
              onAction={() => void onLocateYtDlp()}
              onDismiss={onDismissBinaryError}
            />
          )}

          {/* Actionable System Diagnostics Banner */}
          {binaries && binaries.issues.length > 0 ? (
            <div className="rounded-2xl border border-[#92400e] bg-[var(--cf-warn-bg)] p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <h3 className="text-xs font-bold text-[var(--cf-text)]">
                  {binaries.issues.length} {binaries.issues.length === 1 ? 'Issue' : 'Issues'} Detected in Media Pipeline
                </h3>
              </div>
              <div className="divide-y divide-[var(--cf-border)]">
                {binaries.issues.map((issue) => (
                  <div key={`${issue.id}-${issue.title}`} className="py-3 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--cf-text)]">{issue.title}</div>
                      <p className="text-[11px] text-[var(--cf-text-2)] mt-0.5 leading-relaxed">{issue.detail}</p>
                    </div>
                    <button
                      type="button"
                      disabled={installingYtDlp || installingDeno || rescanning}
                      onClick={() => {
                        if (issue.fixAction === 'install_ytdlp') void onInstallYtDlp();
                        else if (issue.fixAction === 'install_deno') void onInstallDeno();
                        else void handleRescan();
                      }}
                      className="cf-btn-primary h-8 px-3.5 rounded-lg text-xs cursor-pointer shrink-0"
                    >
                      {issue.fixLabel}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : binaries ? (
            <div className="rounded-2xl border border-[#166534] bg-[var(--cf-success-bg)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                <span className="font-semibold text-[var(--cf-text)]">All core media tools verified and ready.</span>
                <span className="text-[var(--cf-text-muted)] font-mono-code text-[11px]">
                  yt-dlp {binaries.ytDlpVersion} • {binaries.jsRuntimeName?.toUpperCase()} v{binaries.jsRuntimeVersion} • FFmpeg
                </span>
              </div>
              <button
                type="button"
                onClick={() => void window.cliforge.binaries.openBinFolder()}
                className="cf-btn-secondary h-8 px-3 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Open Bin Folder</span>
              </button>
            </div>
          ) : null}

          {/* GROUP 1: Required Core Pipeline Tools (Structured List — No Box Grid) */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Wrench}
              title="Core Pipeline Tools (Required)"
              subtitle="Essential binaries used for downloading, probing, and rendering clips"
              actions={
                <button
                  type="button"
                  onClick={() => void window.cliforge.binaries.openBinFolder()}
                  className="text-[11px] font-semibold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Bin Folder</span>
                </button>
              }
            />
            <div className="divide-y divide-[var(--cf-border)]">
              {coreTools.map((tool) => (
                <div key={tool.key} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-bold text-[var(--cf-text)]">{tool.name}</span>
                      <StatusBadge label={tool.statusLabel} tone={tool.tone} />
                    </div>
                    <p className="text-[11px] text-[var(--cf-text-2)]">{tool.role}</p>
                    <p className="text-[10px] font-mono-code text-[var(--cf-text-muted)] truncate">{tool.meta}</p>
                  </div>
                  {tool.action}
                </div>
              ))}
            </div>
          </div>

          {/* GROUP 2: Optional Local AI & GPU Acceleration */}
          <div className="cf-card rounded-2xl overflow-hidden">
            <PanelHeader
              icon={Cpu}
              title="Optional AI & GPU Acceleration"
              subtitle="Not required for Cliforge's Fast Local Engine — only needed if using Local ClipsAI Python"
            />
            <div className="divide-y divide-[var(--cf-border)]">
              {optionalTools.map((tool) => (
                <div key={tool.key} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--cf-text)]">{tool.name}</div>
                    <p className="text-[11px] text-[var(--cf-text-muted)] mt-0.5">{tool.role}</p>
                  </div>
                  <StatusBadge label={tool.statusLabel} tone={tool.tone} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
