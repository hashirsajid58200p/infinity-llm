import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  Server,
  Smartphone,
} from 'lucide-react';

import { formatBytes } from '@/constants/models';
import type { DomDeviceStats, DomModelItem } from '@/dom/bridge/types';
import BlurText from '@/dom/components/BlurText';
import { BrandMark } from '@/dom/components/BrandMark';
import GradientASCII from '@/dom/components/GradientASCII';
import { ProviderBadge } from '@/dom/components/ProviderBadge';
import {
  getProviderPreset,
  PROVIDER_PRESETS,
  type ExecutionMode,
  type ProviderId,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';

interface OnboardingViewProps {
  models: DomModelItem[];
  device: DomDeviceStats;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  activeWorkspaceName: string;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSaveRemoteConfig: (config: RemoteProviderConfig) => void;
  onFetchRemoteModels: (baseUrl: string, apiKey?: string, providerId?: RemoteProviderId) => void;
  onDownloadModel: (modelId: string) => void;
  onLoadModel: (modelId: string) => void;
  onCreateWorkspace?: (name: string) => void;
  onComplete: () => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

type Step = 'welcome' | 'provider' | 'configure';

export function OnboardingView({
  models,
  device,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider,
  remoteModels,
  activeWorkspaceName,
  onSetExecutionMode,
  onSaveRemoteConfig,
  onFetchRemoteModels,
  onDownloadModel,
  onLoadModel,
  onCreateWorkspace,
  onComplete,
  onHaptic,
}: OnboardingViewProps) {
  const initialProvider: ProviderId =
    executionMode === 'remote' ? (remoteConfig.providerId ?? 'ollama') : 'local';

  const [step, setStep] = useState<Step>('welcome');
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>(initialProvider);
  const [baseUrl, setBaseUrl] = useState(
    remoteConfig.baseUrl || getProviderPreset('ollama').defaultBaseUrl
  );
  const [apiKey, setApiKey] = useState(remoteConfig.apiKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [modelName, setModelName] = useState(remoteConfig.modelName ?? '');
  const [workspaceName, setWorkspaceName] = useState('');
  const [fetching, setFetching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const preset = useMemo(() => getProviderPreset(selectedProvider), [selectedProvider]);
  const chatModels = useMemo(() => models.filter((m) => m.role !== 'embedding'), [models]);

  const selectProvider = (id: ProviderId) => {
    onHaptic('selection');
    setSelectedProvider(id);
    setErrorMsg(null);
    if (id !== 'local') {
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
    }
  };

  const handleFetch = async () => {
    if (selectedProvider === 'local') return;
    setErrorMsg(null);
    setFetching(true);
    try {
      await onFetchRemoteModels(baseUrl, apiKey, selectedProvider);
    } finally {
      setFetching(false);
    }
  };

  const handleFinish = () => {
    setErrorMsg(null);
    if (selectedProvider === 'local') {
      onSetExecutionMode('local');
    } else {
      if (!baseUrl.trim()) {
        setErrorMsg('Enter an endpoint URL.');
        return;
      }
      if (preset.requiresApiKey && !apiKey.trim()) {
        setErrorMsg(`Enter your ${preset.shortName} API key.`);
        return;
      }
      if (!modelName.trim()) {
        setErrorMsg('Choose or type a model ID.');
        return;
      }
      onSetExecutionMode('remote');
      onSaveRemoteConfig({
        providerId: selectedProvider,
        label: preset.name,
        baseUrl: baseUrl.trim(),
        modelName: modelName.trim(),
        apiKey: apiKey.trim(),
      });
    }

    const trimmedWs = workspaceName.trim();
    if (trimmedWs && trimmedWs.toLowerCase() !== activeWorkspaceName.toLowerCase()) {
      onCreateWorkspace?.(trimmedWs);
    }
    onHaptic('stamp');
    onComplete();
  };

  const stepIndex = step === 'welcome' ? 1 : step === 'provider' ? 2 : 3;
  const availableRemoteList = remoteModels.length > 0 ? remoteModels : preset.suggestedModels;

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#050507] text-[#F4F4F5]">
      {step === 'welcome' && !device.reducedMotion && (
        <div className="pointer-events-none absolute inset-0 z-0">
          <GradientASCII
            colors={['#52525B', '#F4F4F5', '#D4D4D8', '#A1A1AA']}
            shape="eclipse"
            characters=" =+xX0S8#@"
            cellSize={16}
            density={0.82}
            glyphOpacity={0.8}
            gradientOpacity={0.5}
            glow={0.2}
            speed={0.5}
            dpr={1}
            mouseInteraction={false}
            clickEffect="none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050507]/50 via-transparent to-[#050507]/75" />
        </div>
      )}

      {/* Header */}
      <header className="relative z-10 flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 pb-3 pt-[var(--safe-top)]">
        <div className="flex items-center gap-2.5">
          <BrandMark size="md" />
          <span className="text-sm font-semibold text-[#F4F4F5]">Infinity LLM</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="tabular-nums text-xs text-[#71717A]">Step {stepIndex} of 3</span>
          <button
            type="button"
            onClick={() => {
              onHaptic('tick');
              onComplete();
            }}
            className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]">
            Skip
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex w-full max-w-[540px] flex-col gap-6">
          {step === 'welcome' && (
            <>
              <div className="flex flex-col gap-2 pt-2">
                <h1 className="text-[clamp(1.5rem,1.2rem+1.5vw,2rem)] font-semibold leading-tight tracking-tight text-[#F4F4F5]">
                  {device.reducedMotion ? (
                    'Set up your AI workspace'
                  ) : (
                    <BlurText
                      text="Set up your AI workspace"
                      animateBy="words"
                      direction="bottom"
                      delay={45}
                      stepDuration={0.35}
                      trigger="load"
                      color="#F4F4F5"
                    />
                  )}
                </h1>
                <p className="text-sm leading-relaxed text-[#A1A1AA]">
                  Choose whether to run models locally on your phone, over your home Wi-Fi, or with
                  your own cloud API key. You can switch anytime.
                </p>
              </div>

              <div className="flex flex-col divide-y divide-white/[0.08] rounded-2xl border border-white/[0.08] bg-[#0D0D10]">
                <div className="flex items-start gap-3 p-4">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F5]">On-device offline</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                      Download GGUF models once and chat offline with zero external requests.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-4">
                  <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F5]">Cloud API providers</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                      Connect OpenAI, Anthropic, Gemini, Groq, OpenRouter, or DeepSeek directly.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-4">
                  <Server className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F5]">LAN & private docs</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                      Point to Ollama or LM Studio on your PC and query local PDF/TXT files.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 'provider' && (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F5]">
                  Choose your provider
                </h1>
                <p className="text-xs text-[#A1A1AA]">
                  Pick your primary engine. More providers can be configured later.
                </p>
              </div>

              {(['device', 'cloud', 'lan'] as const).map((cat) => {
                const items = PROVIDER_PRESETS.filter((p) => p.category === cat);
                const heading =
                  cat === 'device'
                    ? 'On-device'
                    : cat === 'cloud'
                      ? 'Cloud APIs'
                      : 'Local server & custom';
                return (
                  <section key={cat} className="flex flex-col gap-2">
                    <h2 className="px-1 text-xs font-medium text-[#71717A]">{heading}</h2>
                    <div className="flex flex-col gap-2">
                      {items.map((item) => {
                        const active = selectedProvider === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectProvider(item.id)}
                            className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                              active
                                ? 'border-white/30 bg-[#16161B]'
                                : 'border-white/[0.08] bg-[#0D0D10] hover:border-white/15'
                            }`}>
                            <ProviderBadge providerId={item.id} />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-[#F4F4F5]">{item.name}</div>
                              <div className="truncate text-xs text-[#A1A1AA]">
                                {item.description}
                              </div>
                            </div>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                active
                                  ? 'border-[#F4F4F5] bg-[#F4F4F5] text-[#050507]'
                                  : 'border-white/20 bg-transparent'
                              }`}>
                              {active && <Check className="h-3 w-3" strokeWidth={2.5} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {step === 'configure' && (
            <>
              <div className="flex items-center gap-3">
                <ProviderBadge providerId={selectedProvider} />
                <div className="min-w-0">
                  <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F5]">
                    {preset.name}
                  </h1>
                  <p className="text-xs text-[#A1A1AA]">{preset.description}</p>
                </div>
              </div>

              {selectedProvider === 'local' ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3.5 py-3 text-xs">
                    <span className="text-[#A1A1AA]">Device profile</span>
                    <span className="tabular-nums font-medium text-[#F4F4F5]">
                      {device.inferenceTier}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="px-1 text-xs font-medium text-[#71717A]">
                      Starter models (optional now)
                    </span>
                    {chatModels.slice(0, 3).map((m) => {
                      const dl = m.downloadState;
                      const pct = dl ? Math.round(dl.progress * 100) : 0;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D0D10] p-3">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-[#F4F4F5]">
                              {m.name}
                            </div>
                            <div className="tabular-nums text-xs text-[#71717A]">
                              {formatBytes(m.sizeBytes)} · {m.ramRequiredGb} GB RAM
                            </div>
                          </div>
                          {dl ? (
                            <span className="tabular-nums text-xs font-medium text-[#E4E4E7]">
                              {pct}%
                            </span>
                          ) : m.isLoaded ? (
                            <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5]">
                              Loaded
                            </span>
                          ) : m.isDownloaded ? (
                            <button
                              type="button"
                              onClick={() => onLoadModel(m.id)}
                              className="min-h-9 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507]">
                              Load
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDownloadModel(m.id)}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#16161B] px-3 text-xs font-medium text-[#F4F4F5] hover:bg-white/10">
                              <Download className="h-3.5 w-3.5" strokeWidth={1.65} />
                              Download
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-4">
                  {preset.allowsCustomBaseUrl ? (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-[#A1A1AA]">Endpoint URL</span>
                      <input
                        type="url"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder={preset.defaultBaseUrl}
                        className="min-h-11 rounded-xl border border-white/10 bg-[#16161B] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/30"
                      />
                    </label>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-[#71717A]">
                      <span>Endpoint</span>
                      <span className="truncate font-mono text-[#A1A1AA]">{baseUrl}</span>
                    </div>
                  )}

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[#A1A1AA]">
                      API Key {preset.requiresApiKey ? '(required)' : '(optional)'}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={preset.keyPlaceholder ?? 'API key'}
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
                    <span className="text-xs font-medium text-[#A1A1AA]">Model</span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={modelName}
                        onChange={(e) => setModelName(e.target.value)}
                        placeholder="e.g. gpt-4o-mini"
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#16161B] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/30"
                      />
                      <button
                        type="button"
                        disabled={fetching}
                        onClick={() => void handleFetch()}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-[#16161B] px-3 text-xs font-medium text-[#F4F4F5] hover:bg-white/10 disabled:opacity-50">
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${fetching ? 'animate-spin' : ''}`}
                          strokeWidth={1.65}
                        />
                        Fetch
                      </button>
                    </div>
                  </label>

                  {availableRemoteList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {availableRemoteList.slice(0, 8).map((id) => (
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
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="px-1 text-xs font-medium text-[#A1A1AA]">
                  First workspace name (optional)
                </span>
                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder={`Default: ${activeWorkspaceName}`}
                  className="min-h-11 rounded-xl border border-white/[0.08] bg-[#0D0D10] px-3 text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-white/25"
                />
              </label>

              {errorMsg && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {errorMsg}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <footer className="relative z-10 shrink-0 border-t border-white/[0.08] bg-[#050507]/90 px-4 pb-[var(--safe-bottom)] pt-3">
        <div className="mx-auto flex w-full max-w-[540px] items-center gap-3">
          {step !== 'welcome' && (
            <button
              type="button"
              onClick={() => {
                onHaptic('tick');
                setStep(step === 'configure' ? 'provider' : 'welcome');
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#16161B] px-4 text-sm font-medium text-[#E4E4E7] transition-colors hover:bg-white/10">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.65} />
              Back
            </button>
          )}

          {step === 'welcome' ? (
            <button
              type="button"
              onClick={() => {
                onHaptic('tick');
                setStep('provider');
              }}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F4F4F5] px-4 text-sm font-semibold text-[#050507] transition-colors hover:bg-white">
              Get started
              <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
            </button>
          ) : step === 'provider' ? (
            <button
              type="button"
              onClick={() => {
                onHaptic('tick');
                setStep('configure');
              }}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F4F4F5] px-4 text-sm font-semibold text-[#050507] transition-colors hover:bg-white">
              Continue
              <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F4F4F5] px-4 text-sm font-semibold text-[#050507] transition-colors hover:bg-white">
              Finish setup
              <Check className="h-4 w-4" strokeWidth={2} />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
