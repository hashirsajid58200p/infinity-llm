import { useState, type ReactNode } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/animate-ui/components/radix/popover';
import { formatBytes } from '@/constants/models';
import type { DomModelItem } from '@/dom/bridge/types';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import { ProviderBadge } from '@/dom/components/ProviderBadge';
import {
  PROVIDER_PRESETS,
  type ExecutionMode,
  type ReasoningEffort,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';

interface ModelPickerPopoverProps {
  trigger: ReactNode;
  executionMode: ExecutionMode;
  autoRoutingEnabled: boolean;
  reasoningEffort: ReasoningEffort;
  activeModelId: string | null;
  models: DomModelItem[];
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSetAutoRoutingEnabled: (enabled: boolean) => void;
  onSetReasoningEffort: (effort: ReasoningEffort) => void;
  onSelectLocalModel: (modelId: string) => void;
  onSelectRemoteProvider: (providerId: RemoteProviderId) => void;
  onOpenSettingsTab: (tab: 'providers' | 'local-models') => void;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom';
  onHaptic?: (type: 'tick' | 'selection') => void;
}

const EFFORT_ITEMS: { id: ReasoningEffort; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

export function ModelPickerPopover({
  trigger,
  executionMode,
  autoRoutingEnabled,
  reasoningEffort,
  activeModelId,
  models,
  remoteConfig,
  remoteConfigsByProvider,
  onSetExecutionMode,
  onSetAutoRoutingEnabled,
  onSetReasoningEffort,
  onSelectLocalModel,
  onSelectRemoteProvider,
  onOpenSettingsTab,
  align = 'center',
  side = 'bottom',
  onHaptic,
}: ModelPickerPopoverProps) {
  const [open, setOpen] = useState(false);

  const downloadedLocals = models.filter((m) => m.isDownloaded);
  const activeLocal =
    models.find((m) => m.id === activeModelId) ?? downloadedLocals[0] ?? null;

  const configuredProviders = PROVIDER_PRESETS.filter((preset) => {
    if (preset.id === 'local') return false;
    const saved =
      remoteConfigsByProvider[preset.id] ??
      (remoteConfig.providerId === preset.id ? remoteConfig : undefined);
    if (!saved) return false;
    if (preset.requiresApiKey) return Boolean(saved.apiKey?.trim());
    return Boolean(saved.baseUrl?.trim());
  });

  const handleClose = () => setOpen(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={10}
        className="w-[300px] max-w-[calc(100vw-24px)] rounded-[22px] border border-white/[0.09] bg-[#0D0D11]/95 p-2 text-[#F4F4F5] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.92)] backdrop-blur-2xl">
        {/* Core Routing Choices */}
        <div className="space-y-0.5">
          {/* Smart Auto Router */}
          <button
            type="button"
            onClick={() => {
              onHaptic?.('selection');
              onSetAutoRoutingEnabled(true);
              handleClose();
            }}
            className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors ${
              autoRoutingEnabled ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
            }`}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#F4F4F5]">
              <IconifyIcon name="sparkles" className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium text-[#F4F4F5]">Auto Router</p>
              <p className="truncate text-[11.5px] text-[#71717A]">
                Picks local or cloud by task
              </p>
            </div>
            {autoRoutingEnabled ? (
              <IconifyIcon name="check" className="h-4 w-4 shrink-0 text-[#F4F4F5]" />
            ) : null}
          </button>

          {/* On-Device Local */}
          <button
            type="button"
            onClick={() => {
              onHaptic?.('selection');
              if (activeLocal) {
                onSetAutoRoutingEnabled(false);
                onSetExecutionMode('local');
                if (!activeLocal.isLoaded) {
                  onSelectLocalModel(activeLocal.id);
                }
                handleClose();
              } else {
                handleClose();
                onOpenSettingsTab('local-models');
              }
            }}
            className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors ${
              !autoRoutingEnabled && executionMode === 'local'
                ? 'bg-white/[0.08]'
                : 'hover:bg-white/[0.04]'
            }`}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#D4D4D8]">
              <IconifyIcon name="local" className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-[#F4F4F5]">
                {activeLocal ? activeLocal.name : 'On-Device Offline'}
              </p>
              <p className="truncate text-[11.5px] text-[#71717A]">
                {activeLocal
                  ? activeLocal.isLoaded
                    ? 'Loaded · Private offline GGUF'
                    : 'Downloaded · Tap to load'
                  : 'Tap to download an offline model'}
              </p>
            </div>
            {!autoRoutingEnabled && executionMode === 'local' ? (
              <IconifyIcon name="check" className="h-4 w-4 shrink-0 text-[#F4F4F5]" />
            ) : !activeLocal ? (
              <IconifyIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#71717A]" />
            ) : null}
          </button>

          {/* Extra downloaded local models if >1 */}
          {downloadedLocals.length > 1 ? (
            <div className="mt-1 space-y-0.5 pl-11 pr-1">
              {downloadedLocals
                .filter((m) => m.id !== activeLocal?.id)
                .slice(0, 2)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onHaptic?.('selection');
                      onSetAutoRoutingEnabled(false);
                      onSetExecutionMode('local');
                      onSelectLocalModel(m.id);
                      handleClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[12px] text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#F4F4F5]">
                    <span className="truncate">{m.name}</span>
                    <span className="text-[10.5px] text-[#71717A]">{formatBytes(m.sizeBytes)}</span>
                  </button>
                ))}
            </div>
          ) : null}

          {/* Configured Cloud Providers */}
          {configuredProviders.map((preset) => {
            const saved =
              remoteConfigsByProvider[preset.id as RemoteProviderId] ?? remoteConfig;
            const isSelected =
              !autoRoutingEnabled &&
              executionMode === 'remote' &&
              remoteConfig.providerId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onHaptic?.('selection');
                  onSetAutoRoutingEnabled(false);
                  onSelectRemoteProvider(preset.id as RemoteProviderId);
                  handleClose();
                }}
                className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors ${
                  isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                }`}>
                <ProviderBadge
                  providerId={preset.id}
                  className="!h-8 !w-8 !rounded-xl !border-0 !bg-white/[0.06]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-[#F4F4F5]">
                    {preset.shortName}
                  </p>
                  <p className="truncate text-[11.5px] text-[#71717A]">
                    {saved?.modelName || 'Default cloud model'}
                  </p>
                </div>
                {isSelected ? (
                  <IconifyIcon name="check" className="h-4 w-4 shrink-0 text-[#F4F4F5]" />
                ) : null}
              </button>
            );
          })}

          {configuredProviders.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                onHaptic?.('tick');
                handleClose();
                onOpenSettingsTab('providers');
              }}
              className="flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-[#71717A]">
                <IconifyIcon name="globe" className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#D4D4D8]">Connect Cloud API</p>
                <p className="truncate text-[11px] text-[#71717A]">
                  Gemini, OpenAI, Groq, Anthropic, Ollama...
                </p>
              </div>
              <IconifyIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#71717A]" />
            </button>
          ) : null}
        </div>

        {/* Inline Thinking Level (Gemini-inspired clarity) */}
        <div className="mt-2 border-t border-white/[0.06] px-2 pt-2.5 pb-1">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-[#71717A]">
              <IconifyIcon name="idea" className="h-3.5 w-3.5" />
              Thinking Level
            </span>
            <span className="text-[11px] capitalize text-[#A1A1AA]">
              {reasoningEffort}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
            {EFFORT_ITEMS.map((item) => {
              const active = reasoningEffort === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onHaptic?.('tick');
                    onSetReasoningEffort(item.id);
                  }}
                  className={`rounded-lg py-1 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#F4F4F5] text-[#050507] shadow-xs'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}>
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Manage Footer */}
        <div className="mt-1.5 border-t border-white/[0.06] pt-1">
          <button
            type="button"
            onClick={() => {
              onHaptic?.('tick');
              handleClose();
              onOpenSettingsTab('local-models');
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-[#F4F4F5]">
            <span className="flex items-center gap-2">
              <IconifyIcon name="settings" className="h-3.5 w-3.5" />
              Manage all models & API keys
            </span>
            <IconifyIcon name="chevronRight" className="h-3.5 w-3.5" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
