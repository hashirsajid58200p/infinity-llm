import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/animate-ui/components/radix/dialog';
import { formatBytes } from '@/constants/models';
import type { DomDeviceStats, DomModelItem } from '@/dom/bridge/types';
import CountUp from '@/dom/components/CountUp';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import { ProviderBadge } from '@/dom/components/ProviderBadge';
import { ConfirmDialog } from '@/dom/overlays/ConfirmDialog';
import {
  SectionLabel,
  SettingsGroup,
  SettingsRow,
  SubPageHeader,
} from '@/dom/screens/settings/SettingsPrimitives';
import {
  listHfRepoGgufFiles,
  searchHuggingFaceGguf,
  type HfGgufFile,
  type HfModelHit,
} from '@/services/hfSearch';
import {
  getProviderPreset,
  PROVIDER_PRESETS,
  type ExecutionMode,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';

interface ProvidersSettingsPageProps {
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  onBack: () => void;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSaveRemoteConfig: (config: RemoteProviderConfig) => void;
  onFetchRemoteModels: (
    baseUrl: string,
    apiKey?: string,
    providerId?: RemoteProviderId
  ) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function ProvidersSettingsPage({
  executionMode,
  remoteConfig,
  remoteConfigsByProvider,
  remoteModels,
  onBack,
  onSetExecutionMode,
  onSaveRemoteConfig,
  onFetchRemoteModels,
  onHaptic,
}: ProvidersSettingsPageProps) {
  const [editingId, setEditingId] = useState<RemoteProviderId | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [modelName, setModelName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const cloudPresets = useMemo(
    () => PROVIDER_PRESETS.filter((p) => p.id !== 'local'),
    []
  );

  const editingPreset = useMemo(
    () => (editingId ? getProviderPreset(editingId) : null),
    [editingId]
  );

  const openEditor = (id: RemoteProviderId) => {
    onHaptic('selection');
    const preset = getProviderPreset(id);
    const saved =
      remoteConfigsByProvider[id] ??
      (remoteConfig.providerId === id ? remoteConfig : undefined);
    setEditingId(id);
    setBaseUrl(saved?.baseUrl || preset.defaultBaseUrl);
    setModelName(saved?.modelName || preset.suggestedModels[0] || '');
    setApiKey(saved?.apiKey ?? '');
    setShowKey(false);
    setSavedNotice(null);
  };

  const handleFetch = async () => {
    if (!editingId) return;
    onHaptic('tick');
    setFetching(true);
    try {
      await onFetchRemoteModels(baseUrl, apiKey, editingId);
    } finally {
      setFetching(false);
    }
  };

  const handleSave = () => {
    if (!editingId || !editingPreset) return;
    onHaptic('stamp');
    onSetExecutionMode('remote');
    onSaveRemoteConfig({
      providerId: editingId,
      label: editingPreset.name,
      baseUrl: baseUrl.trim(),
      modelName: modelName.trim(),
      apiKey: apiKey.trim(),
    });
    setSavedNotice(`${editingPreset.shortName} connected`);
    setTimeout(() => {
      setSavedNotice(null);
      setEditingId(null);
    }, 650);
  };

  const modelChoices =
    editingPreset &&
    remoteModels.length > 0 &&
    remoteConfig.providerId === editingId
      ? remoteModels
      : editingPreset?.suggestedModels ?? [];

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader title="Providers & API Keys" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          <div>
            <SectionLabel>Cloud & Local LAN Endpoints</SectionLabel>
            <SettingsGroup>
              {cloudPresets.map((preset) => {
                const pid = preset.id as RemoteProviderId;
                const saved =
                  remoteConfigsByProvider[pid] ??
                  (remoteConfig.providerId === pid ? remoteConfig : undefined);
                const isConfigured = preset.requiresApiKey
                  ? Boolean(saved?.apiKey?.trim())
                  : Boolean(saved?.baseUrl?.trim());
                const isActive =
                  executionMode === 'remote' && remoteConfig.providerId === pid;

                return (
                  <SettingsRow
                    key={pid}
                    icon={<ProviderBadge providerId={pid} />}
                    title={preset.name}
                    subtitle={
                      isActive
                        ? `Active · ${remoteConfig.modelName || 'Select model'}`
                        : isConfigured
                          ? `Ready · ${saved?.modelName || 'Tap to configure'}`
                          : preset.description
                    }
                    value={
                      isActive ? (
                        <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-semibold text-[#050507]">
                          Active
                        </span>
                      ) : isConfigured ? (
                        <span className="text-[11px] text-emerald-400">Saved</span>
                      ) : undefined
                    }
                    onClick={() => openEditor(pid)}
                  />
                );
              })}
            </SettingsGroup>
          </div>
        </div>
      </div>

      {/* Focused Provider Config Dialog */}
      <Dialog
        open={Boolean(editingId && editingPreset)}
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}>
        <DialogContent className="max-w-[390px] rounded-[24px] border border-white/[0.1] bg-[#0D0D11] p-5 text-[#F4F4F5]">
          {editingPreset && editingId ? (
            <>
              <DialogHeader className="text-left">
                <div className="flex items-center gap-2.5">
                  <ProviderBadge providerId={editingId} />
                  <DialogTitle className="text-[16px] font-semibold text-[#F4F4F5]">
                    {editingPreset.name}
                  </DialogTitle>
                </div>
                <DialogDescription className="mt-1 text-xs text-[#71717A]">
                  {editingPreset.description}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-3 space-y-3">
                {editingPreset.allowsCustomBaseUrl || !editingPreset.defaultBaseUrl ? (
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-[#A1A1AA]">
                      Endpoint Base URL
                    </label>
                    <input
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://api.example.com/v1"
                      className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none focus:border-white/25"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[#A1A1AA]">
                    API Key {editingPreset.requiresApiKey ? '' : '(Optional)'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={editingPreset.keyPlaceholder ?? 'Paste API key...'}
                      className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#050507] pr-10 pl-3 text-[13px] text-[#F4F4F5] outline-none focus:border-white/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? 'Hide key' : 'Show key'}
                      className="absolute right-2 inline-grid h-7 w-7 place-items-center rounded-lg text-[#71717A] hover:text-[#F4F4F5]">
                      {showKey ? (
                        <IconifyIcon name="eyeOff" className="h-4 w-4" />
                      ) : (
                        <IconifyIcon name="eye" className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11.5px] font-medium text-[#A1A1AA]">
                      Model ID
                    </label>
                    <button
                      type="button"
                      disabled={fetching}
                      onClick={() => void handleFetch()}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] disabled:opacity-50">
                      <IconifyIcon
                        name="refresh"
                        className={`h-3 w-3 ${fetching ? 'animate-spin' : ''}`}
                      />
                      <span>{fetching ? 'Fetching...' : 'Fetch models'}</span>
                    </button>
                  </div>
                  <input
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Select or enter model name"
                    className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none focus:border-white/25"
                  />

                  {modelChoices.length > 0 ? (
                    <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                      {modelChoices.slice(0, 12).map((choice) => {
                        const selected = modelName === choice;
                        return (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => setModelName(choice)}
                            className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                              selected
                                ? 'bg-[#F4F4F5] font-semibold text-[#050507]'
                                : 'bg-white/[0.06] text-[#D4D4D8] hover:bg-white/[0.12]'
                            }`}>
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  className="mt-1 flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#F4F4F5] text-[13.5px] font-semibold text-[#050507] transition-transform active:scale-[0.99]">
                  {savedNotice ? (
                    <>
                      <IconifyIcon name="check" className="h-4 w-4" />
                      <span>{savedNotice}</span>
                    </>
                  ) : (
                    <span>Save & Activate</span>
                  )}
                </button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface LocalModelsSettingsPageProps {
  models: DomModelItem[];
  device: DomDeviceStats;
  executionMode: ExecutionMode;
  activeModelId: string | null;
  localVisionReady: boolean;
  onBack: () => void;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onDownload: (modelId: string) => void;
  onPauseDownload: (modelId: string) => void;
  onResumeDownload: (modelId: string) => void;
  onCancelDownload: (modelId: string) => void;
  onLoad: (modelId: string) => void;
  onUnload: () => void;
  onDelete: (modelId: string) => void;
  onImportCustomModel: (url: string, name?: string) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function LocalModelsSettingsPage({
  models,
  device,
  executionMode,
  activeModelId,
  localVisionReady,
  onBack,
  onSetExecutionMode,
  onDownload,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onLoad,
  onUnload,
  onDelete,
  onImportCustomModel,
  onHaptic,
}: LocalModelsSettingsPageProps) {
  const [deleteTarget, setDeleteTarget] = useState<DomModelItem | null>(null);
  const [riskyLoadTarget, setRiskyLoadTarget] = useState<DomModelItem | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState<'search' | 'url'>('search');
  const [hfQuery, setHfQuery] = useState('');
  const [hfSearching, setHfSearching] = useState(false);
  const [hfHits, setHfHits] = useState<HfModelHit[]>([]);
  const [hfRepoFiles, setHfRepoFiles] = useState<{
    repoId: string;
    files: HfGgufFile[];
  } | null>(null);
  const [hfError, setHfError] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState('');
  const [customName, setCustomName] = useState('');

  const ramGbNum = device.totalRamBytes
    ? Number((device.totalRamBytes / 1024 ** 3).toFixed(1))
    : 0;
  const freeDiskGbNum =
    device.availableDiskBytes > 0
      ? Number((device.availableDiskBytes / 1024 ** 3).toFixed(1))
      : 0;

  const runHfSearch = async () => {
    if (hfSearching || !hfQuery.trim()) return;
    setHfError(null);
    setHfRepoFiles(null);
    setHfSearching(true);
    try {
      const hits = await searchHuggingFaceGguf(hfQuery);
      setHfHits(hits);
      if (hits.length === 0) setHfError('No matching GGUF repos found.');
    } catch (err) {
      setHfError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setHfSearching(false);
    }
  };

  const inspectRepo = async (repoId: string) => {
    setHfError(null);
    setHfSearching(true);
    try {
      const files = await listHfRepoGgufFiles(repoId);
      setHfRepoFiles({ repoId, files });
      if (files.length === 0) setHfError('No .gguf files found in repo.');
    } catch (err) {
      setHfError(err instanceof Error ? err.message : 'Could not inspect repo.');
    } finally {
      setHfSearching(false);
    }
  };

  const handleLoadClick = (model: DomModelItem) => {
    if (model.fitStatus === 'risky') {
      onHaptic('tick');
      setRiskyLoadTarget(model);
      return;
    }
    onHaptic('stamp');
    onSetExecutionMode('local');
    onLoad(model.id);
  };

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader
        title="Offline Models"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => {
              onHaptic('tick');
              setImportOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-white/[0.06] px-3 text-[12px] font-medium text-[#F4F4F5] hover:bg-white/[0.1]">
            <IconifyIcon name="plus" className="h-3.5 w-3.5" />
            <span>Import</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          {/* Device Specs Bar */}
          <SettingsGroup>
            <div className="grid grid-cols-3 divide-x divide-white/[0.06] py-3.5 text-center">
              <div>
                <p className="text-[11px] text-[#71717A]">Device RAM</p>
                <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[#F4F4F5]">
                  {ramGbNum > 0 ? <CountUp to={ramGbNum} decimals={1} suffix=" GB" /> : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#71717A]">Free Disk</p>
                <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[#F4F4F5]">
                  {freeDiskGbNum > 0 ? (
                    <CountUp to={freeDiskGbNum} decimals={1} suffix=" GB" />
                  ) : (
                    'Web'
                  )}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#71717A]">Local Vision</p>
                <p
                  className={`mt-0.5 inline-flex items-center justify-center gap-1 text-[13px] font-medium ${
                    localVisionReady ? 'text-emerald-400' : 'text-[#A1A1AA]'
                  }`}>
                  <IconifyIcon name="eye" className="h-3.5 w-3.5" />
                  <span>{localVisionReady ? 'Ready' : 'Standard'}</span>
                </p>
              </div>
            </div>
          </SettingsGroup>

          {/* GGUF Catalog */}
          <div>
            <SectionLabel>Available Open-Weight Models</SectionLabel>
            <div className="space-y-2.5">
              {models.map((m) => {
                const isLoaded = m.id === activeModelId && executionMode === 'local';
                const dl = m.downloadState;
                const pct = dl ? Math.round(dl.progress * 100) : 0;

                return (
                  <div
                    key={m.id}
                    className={`rounded-[20px] border p-4 transition-colors ${
                      isLoaded
                        ? 'border-white/25 bg-[#121218]'
                        : 'border-white/[0.07] bg-[#0D0D10]'
                    }`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14.5px] font-semibold text-[#F4F4F5]">
                            {m.name}
                          </span>
                          {m.supportsVision ? (
                            <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[#E4E4E7]">
                              Vision
                            </span>
                          ) : null}
                          {m.role === 'embedding' ? (
                            <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[#A1A1AA]">
                              RAG Embeddings
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#71717A]">
                          {formatBytes(m.sizeBytes)} · Needs {m.ramRequiredGb} GB RAM ·{' '}
                          <span
                            className={
                              m.fitStatus === 'optimal'
                                ? 'text-emerald-400'
                                : m.fitStatus === 'risky'
                                  ? 'text-amber-400'
                                  : 'text-[#A1A1AA]'
                            }>
                            {m.fitStatus === 'optimal'
                              ? 'Great fit'
                              : m.fitStatus === 'risky'
                                ? 'Heavy fit'
                                : 'Fits'}
                          </span>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {m.isLoading ? (
                          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs text-[#E4E4E7]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {Math.round(m.loadProgress * 100)}%
                          </span>
                        ) : m.isLoaded ? (
                          <button
                            type="button"
                            onClick={() => {
                              onHaptic('tick');
                              onUnload();
                            }}
                            className="h-9 rounded-full bg-[#F4F4F5] px-3.5 text-xs font-semibold text-[#050507]">
                            Active · Unload
                          </button>
                        ) : m.isDownloaded ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleLoadClick(m)}
                              className="h-9 rounded-full bg-white/[0.1] px-3.5 text-xs font-medium text-[#F4F4F5] hover:bg-white/[0.18]">
                              Load
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${m.name}`}
                              onClick={() => setDeleteTarget(m)}
                              className="inline-grid h-9 w-9 place-items-center rounded-full text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                              <IconifyIcon name="trash" className="h-4 w-4" />
                            </button>
                          </>
                        ) : dl ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                dl.isPaused ? onResumeDownload(m.id) : onPauseDownload(m.id)
                              }
                              className="inline-grid h-8 w-8 place-items-center rounded-full bg-white/[0.08] text-[#F4F4F5]">
                              {dl.isPaused ? (
                                <IconifyIcon name="play" className="h-3.5 w-3.5" />
                              ) : (
                                <IconifyIcon name="pause" className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onCancelDownload(m.id)}
                              className="inline-grid h-8 w-8 place-items-center rounded-full bg-white/[0.05] text-[#A1A1AA]">
                              <IconifyIcon name="close" className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onHaptic('selection');
                              onDownload(m.id);
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:bg-white/[0.14]">
                            <IconifyIcon name="download" className="h-3.5 w-3.5" />
                            <span>Get</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {dl ? (
                      <div className="mt-3">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full bg-[#F4F4F5] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="mt-1 flex justify-between text-[11px] tabular-nums text-[#71717A]">
                          <span>{dl.isPaused ? 'Paused' : 'Downloading...'}</span>
                          <span>{pct}%</span>
                        </p>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete offline model?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${formatBytes(deleteTarget.sizeBytes)}) from storage?`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            onHaptic('stamp');
            onDelete(deleteTarget.id);
          }
        }}
      />

      {/* OOM Risk Confirmation */}
      <ConfirmDialog
        open={Boolean(riskyLoadTarget)}
        onOpenChange={(open) => {
          if (!open) setRiskyLoadTarget(null);
        }}
        title="High memory warning"
        description={riskyLoadTarget?.fitReason ?? ''}
        confirmLabel="Load anyway"
        onConfirm={() => {
          if (riskyLoadTarget) {
            onHaptic('stamp');
            onSetExecutionMode('local');
            onLoad(riskyLoadTarget.id);
          }
        }}
      />

      {/* HF Search / Custom GGUF Import */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-[390px] rounded-[24px] border border-white/[0.1] bg-[#0D0D11] p-5 text-[#F4F4F5]">
          <DialogHeader className="text-left">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-[#F4F4F5]">
                <IconifyIcon name="huggingface" className="h-4 w-4" />
              </span>
              <DialogTitle className="text-[16px] font-semibold">Add Custom GGUF</DialogTitle>
            </div>
            <DialogDescription className="text-xs text-[#71717A]">
              Search Hugging Face or paste any HTTPS <code>.gguf</code> link.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 grid grid-cols-2 rounded-xl bg-[#050507] p-1 text-xs">
            {(
              [
                { id: 'search', label: 'Search HF' },
                { id: 'url', label: 'Direct URL' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setImportTab(t.id)}
                className={`h-8 rounded-lg font-medium ${
                  importTab === t.id
                    ? 'bg-[#F4F4F5] text-[#050507]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}>
                {t.label}
              </button>
            ))}
          </div>

          {importTab === 'search' ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex gap-2">
                <input
                  value={hfQuery}
                  onChange={(e) => setHfQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runHfSearch();
                  }}
                  placeholder="e.g. Qwen3-1.7B GGUF"
                  className="h-9 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
                />
                <button
                  type="button"
                  disabled={hfSearching}
                  onClick={() => void runHfSearch()}
                  className="inline-grid h-9 w-9 place-items-center rounded-xl bg-[#F4F4F5] text-[#050507]">
                  <IconifyIcon name="search" className="h-4 w-4" />
                </button>
              </div>
              {hfError ? <p className="text-xs text-red-400">{hfError}</p> : null}

              {hfRepoFiles ? (
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {hfRepoFiles.files.map((file) => (
                    <button
                      key={file.downloadUrl}
                      type="button"
                      onClick={() => {
                        onImportCustomModel(file.downloadUrl, file.filename);
                        setImportOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-[#141418] px-3 py-2 text-left text-xs hover:bg-white/[0.08]">
                      <span className="truncate text-[#F4F4F5]">{file.filename}</span>
                      <span className="ml-2 shrink-0 text-[#71717A]">
                        {file.quantLabel}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {hfHits.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => void inspectRepo(hit.id)}
                      className="flex w-full items-center justify-between rounded-xl bg-[#141418] px-3 py-2 text-left text-xs hover:bg-white/[0.08]">
                      <span className="truncate text-[#F4F4F5]">{hit.id}</span>
                      <span className="ml-2 shrink-0 text-[#71717A]">↓ {hit.downloads}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Model name (optional)"
                className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
              />
              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://huggingface.co/.../resolve/main/model.gguf"
                className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
              />
              <button
                type="button"
                disabled={!customUrl.trim()}
                onClick={() => {
                  onImportCustomModel(customUrl.trim(), customName.trim() || undefined);
                  setCustomUrl('');
                  setCustomName('');
                  setImportOpen(false);
                }}
                className="h-10 w-full rounded-xl bg-[#F4F4F5] text-xs font-semibold text-[#050507] disabled:opacity-40">
                Download GGUF
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
