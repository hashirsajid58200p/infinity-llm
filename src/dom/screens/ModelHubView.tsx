import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Link2,
  MemoryStick,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/animate-ui/components/radix/dialog';
import { formatBytes } from '@/constants/models';
import type { DomDeviceStats, DomModelItem, ShellScreen } from '@/dom/bridge/types';
import { ProviderBadge } from '@/dom/components/ProviderBadge';
import SpotlightCard from '@/dom/components/SpotlightCard';
import { ConfirmDialog } from '@/dom/overlays/ConfirmDialog';
import {
  type HfGgufFile,
  type HfModelHit,
  listHfRepoGgufFiles,
  searchHuggingFaceGguf,
} from '@/services/hfSearch';
import {
  getProviderPreset,
  PROVIDER_PRESETS,
  type ExecutionMode,
  type ProviderId,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';

interface ModelHubViewProps {
  models: DomModelItem[];
  device: DomDeviceStats;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  activeModelId: string | null;
  onNavigate: (screen: ShellScreen) => void;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSaveRemoteConfig: (config: RemoteProviderConfig) => void;
  onFetchRemoteModels: (baseUrl: string, apiKey?: string, providerId?: RemoteProviderId) => void;
  onDownload: (modelId: string) => void;
  onPauseDownload: (modelId: string) => void;
  onResumeDownload: (modelId: string) => void;
  onCancelDownload: (modelId: string) => void;
  onLoad: (modelId: string) => void;
  onUnload: () => void;
  onDelete: (modelId: string) => void;
  onImportCustomModel: (url: string, name?: string) => void;
  onReopenOnboarding: () => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

type HubTab = 'providers' | 'models';

export function ModelHubView({
  models,
  device,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider,
  remoteModels,
  activeModelId,
  onNavigate,
  onSetExecutionMode,
  onSaveRemoteConfig,
  onFetchRemoteModels,
  onDownload,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onLoad,
  onUnload,
  onDelete,
  onImportCustomModel,
  onReopenOnboarding,
  onHaptic,
}: ModelHubViewProps) {
  const activeProviderId: ProviderId =
    executionMode === 'remote' ? (remoteConfig.providerId ?? 'ollama') : 'local';

  const [tab, setTab] = useState<HubTab>(executionMode === 'local' ? 'models' : 'providers');
  const [editingProvider, setEditingProvider] = useState<RemoteProviderId>(
    remoteConfig.providerId ?? 'openai'
  );
  const [baseUrl, setBaseUrl] = useState(
    remoteConfig.baseUrl || getProviderPreset(remoteConfig.providerId ?? 'openai').defaultBaseUrl
  );
  const [modelName, setModelName] = useState(remoteConfig.modelName);
  const [apiKey, setApiKey] = useState(remoteConfig.apiKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DomModelItem | null>(null);
  const [riskyLoadTarget, setRiskyLoadTarget] = useState<DomModelItem | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState<'search' | 'url'>('search');
  const [hfQuery, setHfQuery] = useState('');
  const [hfSearching, setHfSearching] = useState(false);
  const [hfHits, setHfHits] = useState<HfModelHit[]>([]);
  const [hfRepoFiles, setHfRepoFiles] = useState<{ repoId: string; files: HfGgufFile[] } | null>(
    null
  );
  const [hfError, setHfError] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState('');
  const [customName, setCustomName] = useState('');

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

  const editingPreset = useMemo(() => getProviderPreset(editingProvider), [editingProvider]);
  const activePreset = useMemo(() => getProviderPreset(activeProviderId), [activeProviderId]);
  const activeLocalModel = models.find((m) => m.id === activeModelId) ?? null;

  const ramGb = device.totalRamBytes
    ? `${(device.totalRamBytes / 1024 ** 3).toFixed(1)} GB`
    : 'Unknown';
  const freeDisk =
    device.availableDiskBytes > 0 ? formatBytes(device.availableDiskBytes) : 'Web preview';

  const selectProviderCard = (id: ProviderId) => {
    onHaptic('selection');
    setSavedNotice(null);
    if (id === 'local') {
      onSetExecutionMode('local');
      setTab('models');
      return;
    }
    setEditingProvider(id);
    const next = getProviderPreset(id);
    const saved =
      remoteConfigsByProvider[id] ?? (remoteConfig.providerId === id ? remoteConfig : undefined);
    if (saved) {
      setBaseUrl(saved.baseUrl || next.defaultBaseUrl);
      setModelName(saved.modelName || next.suggestedModels[0] || '');
      setApiKey(saved.apiKey ?? '');
    } else {
      setBaseUrl(next.defaultBaseUrl);
      setModelName(next.suggestedModels[0] ?? '');
      setApiKey('');
    }
  };

  const handleFetch = async () => {
    onHaptic('tick');
    setFetching(true);
    try {
      await onFetchRemoteModels(baseUrl, apiKey, editingProvider);
    } finally {
      setFetching(false);
    }
  };

  const handleSaveProvider = () => {
    onHaptic('stamp');
    onSetExecutionMode('remote');
    onSaveRemoteConfig({
      providerId: editingProvider,
      label: editingPreset.name,
      baseUrl: baseUrl.trim(),
      modelName: modelName.trim(),
      apiKey: apiKey.trim(),
    });
    setSavedNotice(`${editingPreset.shortName} active`);
    setTimeout(() => setSavedNotice(null), 2400);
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

  const modelChoices =
    remoteModels.length > 0 && remoteConfig.providerId === editingProvider
      ? remoteModels
      : editingPreset.suggestedModels;

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 pb-3 pt-[var(--safe-top)]">
        <button
          type="button"
          onClick={() => {
            onHaptic('tick');
            onNavigate('home');
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/20">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.65} />
          Back
        </button>

        <h1 className="text-sm font-semibold text-[#F4F4F5]">Providers & models</h1>

        <button
          type="button"
          onClick={() => {
            onHaptic('tick');
            setImportOpen(true);
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/20">
          <Link2 className="h-3.5 w-3.5" strokeWidth={1.65} />
          Import
        </button>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Provider sections"
        className="flex shrink-0 border-b border-white/[0.08] px-4">
        {(
          [
            { id: 'providers', label: 'Providers' },
            { id: 'models', label: 'On-device GGUF' },
          ] as const
        ).map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                onHaptic('selection');
                setTab(item.id);
              }}
              className={`relative min-h-11 flex-1 px-3 text-xs font-medium transition-colors ${
                selected ? 'text-[#F4F4F5]' : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}>
              {item.label}
              {selected && (
                <span className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-[#F4F4F5]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 pb-6">
          {/* Active Engine Summary */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3.5 py-3">
            <div className="min-w-0">
              <div className="text-[11px] text-[#71717A]">Active engine</div>
              <div className="truncate text-sm font-medium text-[#F4F4F5]">
                {executionMode === 'remote'
                  ? `${activePreset.shortName} · ${remoteConfig.modelName || 'Model not set'}`
                  : activeLocalModel
                    ? `On-device · ${activeLocalModel.name}`
                    : 'On-device · No model loaded'}
              </div>
            </div>
            <span className="shrink-0 rounded-lg border border-white/10 bg-[#16161B] px-2.5 py-1 text-[11px] font-medium text-[#E4E4E7]">
              {executionMode === 'remote' ? 'API / LAN' : 'Offline'}
            </span>
          </div>

          {tab === 'providers' ? (
            <>
              {/* Provider Picker */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PROVIDER_PRESETS.map((p) => {
                  const isActiveEngine = activeProviderId === p.id;
                  const isEditing = p.id !== 'local' && editingProvider === p.id;
                  const hasSaved =
                    p.id !== 'local' &&
                    Boolean(
                      remoteConfigsByProvider[p.id]?.apiKey?.trim() ||
                        remoteConfigsByProvider[p.id]?.modelName?.trim()
                    );
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectProviderCard(p.id)}
                      className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                        isEditing || isActiveEngine
                          ? 'border-white/30 bg-[#16161B]'
                          : 'border-white/[0.08] bg-[#0D0D10] hover:border-white/15'
                      }`}>
                      <ProviderBadge providerId={p.id} className="h-7 w-7" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-[#F4F4F5]">
                          {p.shortName}
                        </div>
                        {isActiveEngine ? (
                          <div className="text-[10px] text-emerald-400">Active</div>
                        ) : hasSaved ? (
                          <div className="text-[10px] text-[#71717A]">Saved</div>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Remote Provider Configuration */}
              <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ProviderBadge providerId={editingProvider} />
                    <div>
                      <div className="text-sm font-semibold text-[#F4F4F5]">
                        {editingPreset.name}
                      </div>
                      <div className="text-xs text-[#71717A]">{editingPreset.description}</div>
                    </div>
                  </div>
                </div>

                {editingProvider === 'ollama' && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBaseUrl('http://192.168.1.10:11434/v1')}
                      className="min-h-8 rounded-lg border border-white/10 bg-[#16161B] px-2.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]">
                      Ollama :11434
                    </button>
                    <button
                      type="button"
                      onClick={() => setBaseUrl('http://192.168.1.10:1234/v1')}
                      className="min-h-8 rounded-lg border border-white/10 bg-[#16161B] px-2.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]">
                      LM Studio :1234
                    </button>
                  </div>
                )}

                {editingPreset.allowsCustomBaseUrl ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[#A1A1AA]">Endpoint URL</span>
                    <input
                      type="url"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder={editingPreset.defaultBaseUrl}
                      className="min-h-11 rounded-xl border border-white/10 bg-[#16161B] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/30"
                    />
                  </label>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#16161B] px-3 py-2.5 text-xs">
                    <span className="text-[#71717A]">Endpoint</span>
                    <span className="truncate font-mono text-[#A1A1AA]">{baseUrl}</span>
                  </div>
                )}

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#A1A1AA]">
                    API key {editingPreset.requiresApiKey ? '(required)' : '(optional)'}
                  </span>
                  <div className="flex gap-2">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={editingPreset.keyPlaceholder ?? 'API key'}
                      className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16161B] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/30"
                    />
                    <button
                      type="button"
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      onClick={() => setShowKey((v) => !v)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#16161B] text-[#A1A1AA] hover:text-[#F4F4F5]">
                      {showKey ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.65} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.65} />
                      )}
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#A1A1AA]">Model ID</span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      placeholder="Select or enter model ID"
                      className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16161B] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/30"
                    />
                    <button
                      type="button"
                      disabled={fetching}
                      onClick={() => void handleFetch()}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-[#16161B] px-3 text-xs font-medium text-[#E4E4E7] hover:bg-white/10 disabled:opacity-50">
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${fetching ? 'animate-spin' : ''}`}
                        strokeWidth={1.65}
                      />
                      Fetch
                    </button>
                  </div>
                </label>

                {modelChoices.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {modelChoices.slice(0, 10).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onHaptic('selection');
                          setModelName(id);
                        }}
                        className={`min-h-8 rounded-lg border px-2.5 text-xs transition-colors ${
                          modelName === id
                            ? 'border-white/30 bg-white/15 text-[#F4F4F5]'
                            : 'border-white/[0.08] bg-[#16161B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}>
                        {id}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSaveProvider}
                  className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#F4F4F5] px-4 text-sm font-semibold text-[#050507] transition-colors hover:bg-white">
                  {savedNotice ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={2} />
                      {savedNotice}
                    </>
                  ) : (
                    `Save & use ${editingPreset.shortName}`
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onHaptic('tick');
                  onReopenOnboarding();
                }}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 self-center rounded-xl px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5]">
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
                Run setup wizard again
              </button>
            </>
          ) : (
            <>
              {/* Device Hardware Row */}
              <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2.5">
                    <MemoryStick className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#71717A]">Device memory</div>
                      <div className="tabular-nums text-sm font-semibold text-[#F4F4F5]">
                        {ramGb}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <HardDrive className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#71717A]">Free storage</div>
                      <div className="tabular-nums text-sm font-semibold text-[#F4F4F5]">
                        {freeDisk}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
                  <span className="text-[#71717A]">Context profile</span>
                  <span className="tabular-nums text-[#E4E4E7]">{device.inferenceTier}</span>
                </div>
              </div>

              {device.platform === 'web' && (
                <div className="rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3.5 py-2.5 text-xs text-[#A1A1AA]">
                  Web preview mode: native GGUF downloads run on Android/iOS builds.
                </div>
              )}

              {/* GGUF Model Cards */}
              <div className="flex flex-col gap-3">
                {models.map((model) => {
                  const dl = model.downloadState;
                  const dlPct = dl ? Math.round(dl.progress * 100) : 0;
                  const loadPct = Math.round(model.loadProgress * 100);

                  return (
                    <SpotlightCard
                      key={model.id}
                      spotlightColor="#E4E4E7"
                      intensity={0.07}
                      borderGlow={0.22}
                      ambient={false}
                      className="flex flex-col gap-3 rounded-2xl bg-[#0D0D10] p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                            {model.name}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#A1A1AA]">{model.description}</p>
                        </div>
                        {model.isLoaded && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-medium text-[#F4F4F5]">
                            <Check className="h-3 w-3" strokeWidth={2} />
                            Loaded
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          model.quantization,
                          formatBytes(model.downloadedSizeBytes ?? model.sizeBytes),
                          `${model.ramRequiredGb} GB RAM`,
                          model.license,
                        ].map((tag) => (
                          <span
                            key={tag}
                            className="tabular-nums rounded-md border border-white/[0.06] bg-[#16161B] px-2 py-0.5 text-[11px] text-[#A1A1AA]">
                            {tag}
                          </span>
                        ))}
                        {model.fitStatus !== 'optimal' && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                              model.fitStatus === 'risky'
                                ? 'border-red-500/30 bg-red-500/10 text-red-300'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                            }`}>
                            <AlertTriangle className="h-3 w-3" strokeWidth={1.65} />
                            {model.fitStatus === 'risky' ? 'High memory' : 'Tight RAM'}
                          </span>
                        )}
                      </div>

                      {dl && (
                        <div className="flex flex-col gap-1.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-[#F4F4F5] transition-[width]"
                              style={{ width: `${dlPct}%` }}
                            />
                          </div>
                          <div className="flex justify-between tabular-nums text-[11px] text-[#71717A]">
                            <span>{dl.isPaused ? `${dlPct}% · Paused` : `${dlPct}%`}</span>
                            <span>
                              {formatBytes(dl.bytesWritten)} / {formatBytes(dl.totalBytes)}
                            </span>
                          </div>
                        </div>
                      )}

                      {model.isLoading && (
                        <div className="tabular-nums text-xs text-[#A1A1AA]">
                          Loading weights ({loadPct}%)...
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        {dl ? (
                          <>
                            {dl.isPaused ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onHaptic('tick');
                                  onResumeDownload(model.id);
                                }}
                                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#16161B] text-xs font-medium text-[#F4F4F5] hover:bg-white/10">
                                <Play className="h-3.5 w-3.5" strokeWidth={1.65} />
                                Resume
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onHaptic('tick');
                                  onPauseDownload(model.id);
                                }}
                                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16161B] text-xs font-medium text-[#E4E4E7] hover:bg-white/10">
                                <Pause className="h-3.5 w-3.5" strokeWidth={1.65} />
                                Pause
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Cancel download"
                              onClick={() => {
                                onHaptic('tick');
                                onCancelDownload(model.id);
                              }}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20">
                              <X className="h-4 w-4" strokeWidth={1.65} />
                            </button>
                          </>
                        ) : !model.isDownloaded ? (
                          <button
                            type="button"
                            onClick={() => {
                              onHaptic('pulse');
                              onDownload(model.id);
                            }}
                            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507] transition-colors hover:bg-white">
                            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Download ({formatBytes(model.sizeBytes)})
                          </button>
                        ) : (
                          <>
                            {model.role === 'embedding' ? (
                              <div className="flex min-h-10 flex-1 items-center justify-center rounded-xl border border-white/10 bg-[#16161B] text-xs text-[#A1A1AA]">
                                RAG embedder ready
                              </div>
                            ) : model.isLoaded ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onHaptic('tick');
                                  onUnload();
                                }}
                                className="min-h-10 flex-1 rounded-xl border border-white/15 bg-[#16161B] text-xs font-medium text-[#E4E4E7] hover:bg-white/10">
                                Unload
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={model.isLoading}
                                onClick={() => handleLoadClick(model)}
                                className="min-h-10 flex-1 rounded-xl bg-[#F4F4F5] text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-45">
                                {model.isLoading ? `Loading ${loadPct}%...` : 'Load model'}
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete ${model.name}`}
                              onClick={() => {
                                onHaptic('tick');
                                setDeleteTarget(model);
                              }}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-300 hover:bg-red-500/20">
                              <Trash2 className="h-4 w-4" strokeWidth={1.65} />
                            </button>
                          </>
                        )}
                      </div>
                    </SpotlightCard>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete local model?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${formatBytes(deleteTarget.sizeBytes)}) from device storage?`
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

      {/* Custom Hugging Face GGUF Search & Import */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-[380px] rounded-2xl border border-white/15 bg-[#0D0D10] p-5 text-[#F4F4F5]">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base font-semibold text-[#F4F4F5]">
              Add Hugging Face GGUF
            </DialogTitle>
            <DialogDescription className="text-xs text-[#A1A1AA]">
              Search public GGUF repos or paste a direct HTTPS <code className="text-[#F4F4F5]">.gguf</code> link.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 grid grid-cols-2 rounded-xl border border-white/10 bg-[#16161B] p-0.5 text-xs">
            {(
              [
                { id: 'search', label: 'Search HF' },
                { id: 'url', label: 'Direct URL' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setImportTab(item.id)}
                className={`min-h-8 rounded-lg font-medium transition-colors ${
                  importTab === item.id
                    ? 'bg-[#F4F4F5] text-[#050507]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}>
                {item.label}
              </button>
            ))}
          </div>

          {importTab === 'search' ? (
            <div className="mt-2 flex flex-col gap-2.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="e.g. Qwen2.5-0.5B or Gemma-3"
                  value={hfQuery}
                  onChange={(e) => setHfQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void runHfSearch();
                    }
                  }}
                  className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16161B] px-3 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/25"
                />
                <button
                  type="button"
                  disabled={hfSearching || !hfQuery.trim()}
                  onClick={() => void runHfSearch()}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507] disabled:opacity-45">
                  <Search className="h-3.5 w-3.5" strokeWidth={2} />
                  {hfSearching ? '...' : 'Go'}
                </button>
              </div>

              {hfError && <div className="text-[11px] text-red-400">{hfError}</div>}

              {hfRepoFiles ? (
                <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setHfRepoFiles(null)}
                    className="self-start text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]">
                    ← Back to repos
                  </button>
                  {hfRepoFiles.files.length === 0 ? (
                    <div className="text-xs text-[#71717A]">No .gguf files in main branch.</div>
                  ) : (
                    hfRepoFiles.files.map((file) => (
                      <button
                        key={file.downloadUrl}
                        type="button"
                        onClick={() => {
                          onHaptic('stamp');
                          onImportCustomModel(
                            file.downloadUrl,
                            `${hfRepoFiles.repoId.split('/').pop()} (${file.quantLabel})`
                          );
                          setImportOpen(false);
                        }}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#16161B] px-3 py-2 text-left hover:border-white/25">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-[#F4F4F5]">
                            {file.filename}
                          </div>
                          <div className="tabular-nums text-[10px] text-[#71717A]">
                            {file.quantLabel} · {file.sizeBytes > 0 ? formatBytes(file.sizeBytes) : 'GGUF'}
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-[11px] font-medium text-[#E4E4E7]">
                          Add
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                hfHits.length > 0 && (
                  <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                    {hfHits.map((hit) => (
                      <button
                        key={hit.id}
                        type="button"
                        onClick={async () => {
                          setHfError(null);
                          setHfSearching(true);
                          try {
                            const files = await listHfRepoGgufFiles(hit.id);
                            setHfRepoFiles({ repoId: hit.id, files });
                          } catch (err) {
                            setHfError(err instanceof Error ? err.message : 'Failed to load files.');
                          } finally {
                            setHfSearching(false);
                          }
                        }}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#16161B] px-3 py-2 text-left hover:border-white/25">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-[#F4F4F5]">
                            {hit.id}
                          </div>
                          <div className="tabular-nums text-[10px] text-[#71717A]">
                            {hit.downloads.toLocaleString()} downloads · ♥ {hit.likes}
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-[11px] text-[#A1A1AA]">Files →</span>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          ) : (
            <>
              <div className="mt-2 flex flex-col gap-2.5">
                <input
                  type="text"
                  placeholder="Display name (e.g. Qwen 0.5B)"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="min-h-10 rounded-xl border border-white/10 bg-[#16161B] px-3 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/25"
                />
                <input
                  type="url"
                  placeholder="https://huggingface.co/.../resolve/main/model.gguf"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="min-h-10 rounded-xl border border-white/10 bg-[#16161B] px-3 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/25"
                />
              </div>

              <DialogFooter className="mt-3 flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="min-h-10 rounded-xl border border-white/10 bg-[#16161B] px-3.5 text-xs font-medium text-[#A1A1AA]">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!customUrl.trim()}
                  onClick={() => {
                    onHaptic('stamp');
                    onImportCustomModel(customUrl, customName);
                    setCustomUrl('');
                    setCustomName('');
                    setImportOpen(false);
                  }}
                  className="min-h-10 rounded-xl bg-[#F4F4F5] px-3.5 text-xs font-semibold text-[#050507] disabled:opacity-40">
                  Add model
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
