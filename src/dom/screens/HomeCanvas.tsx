import { useMemo } from 'react';
import { Blur } from '@/components/animate-ui/primitives/effects/blur';
import { BrandMark } from '@/dom/components/BrandMark';
import { IconifyIcon, type IconifyName } from '@/dom/components/icons/IconifyIcons';
import { ModelPickerPopover } from '@/dom/components/ModelPickerPopover';
import PromptBar, {
  type PromptBarCommand,
  type PromptBarSource,
} from '@/dom/components/PromptBar';
import type {
  DomModelItem,
  DomPendingImage,
  DomSpeechRecognitionState,
  ShellScreen,
} from '@/dom/bridge/types';
import type { DocumentRecord } from '@/db/database';
import {
  PROVIDER_PRESETS,
  type ExecutionMode,
  type ReasoningEffort,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import type { SlashPresetRecord } from '@/services/slashCommands';
import { QUICK_PROMPT_PRESETS } from '@/theme/infinityTokens';

interface HomeCanvasProps {
  models: DomModelItem[];
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider?: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  activeModelId: string | null;
  loadingModelId: string | null;
  autoRoutingEnabled?: boolean;
  reasoningEffort?: ReasoningEffort;
  ragEnabled?: boolean;
  activeWorkspaceName: string;
  suggestedPromptsJson?: string | null;
  slashPresets: SlashPresetRecord[];
  documents: DocumentRecord[];
  isIndexingDocument: boolean;
  isGenerating: boolean;
  pendingImage: DomPendingImage | null;
  reducedMotion: boolean;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onNavigate: (screen: ShellScreen) => void;
  onOpenSettingsTab?: (
    tab: 'main' | 'providers' | 'local-models' | 'knowledge' | 'workspace' | 'memory' | 'privacy'
  ) => void;
  onAttachDocument: () => void;
  onPickImage: (source?: 'library' | 'camera') => void;
  onClearPendingImage: () => void;
  onToggleRag?: (enabled: boolean) => void;
  onSetExecutionMode?: (mode: ExecutionMode) => void;
  onSetAutoRoutingEnabled?: (enabled: boolean) => void;
  onSetReasoningEffort?: (effort: ReasoningEffort) => void;
  onSelectLocalModel?: (modelId: string) => void;
  onSelectRemoteProvider?: (providerId: RemoteProviderId) => void;
  onDictate?: () => string | void | Promise<string | void>;
  speechRecognition?: DomSpeechRecognitionState;
  onStartListening?: () => void;
  onStopListening?: () => void;
  onSelectModel?: (modelKey: string) => void;
  onSendPrompt: (text: string, selectedModelId?: string) => void;
  onStopGeneration: () => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function HomeCanvas({
  models,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider = {},
  activeModelId,
  loadingModelId,
  autoRoutingEnabled = false,
  reasoningEffort = 'medium',
  ragEnabled = true,
  activeWorkspaceName,
  suggestedPromptsJson,
  slashPresets,
  documents,
  isIndexingDocument,
  isGenerating,
  pendingImage,
  reducedMotion,
  onOpenHistory,
  onNavigate,
  onOpenSettingsTab,
  onAttachDocument,
  onPickImage,
  onClearPendingImage,
  onToggleRag,
  onSetExecutionMode,
  onSetAutoRoutingEnabled,
  onSetReasoningEffort,
  onSelectLocalModel,
  onSelectRemoteProvider,
  onDictate,
  speechRecognition,
  onStartListening,
  onStopListening,
  onSelectModel,
  onSendPrompt,
  onStopGeneration,
  onHaptic,
}: HomeCanvasProps) {
  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const loadingModel = models.find((m) => m.id === loadingModelId) ?? null;

  const currentProviderLabel = useMemo(() => {
    if (autoRoutingEnabled) return 'Auto Router';
    if (executionMode === 'remote') {
      const preset = PROVIDER_PRESETS.find((p) => p.id === remoteConfig.providerId);
      return remoteConfig.modelName?.trim() || preset?.shortName || 'Cloud API';
    }
    if (loadingModel) return `Loading ${loadingModel.name}...`;
    if (activeModel) return activeModel.name;
    return 'Select Model';
  }, [autoRoutingEnabled, executionMode, remoteConfig, loadingModel, activeModel]);

  const workspaceQuickPrompts = useMemo(() => {
    if (suggestedPromptsJson) {
      try {
        const parsed = JSON.parse(suggestedPromptsJson) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 3);
          if (valid.length > 0) {
            return valid.map((prompt) => ({ label: prompt, prompt }));
          }
        }
      } catch {
        // Fallback to presets
      }
    }
    return QUICK_PROMPT_PRESETS.slice(0, 3).map((p) => ({
      label: p.title,
      prompt: p.prompt,
    }));
  }, [suggestedPromptsJson]);

  const promptSources = useMemo<PromptBarSource[]>(
    () =>
      documents.map((d) => ({
        key: d.id,
        name: d.filename.replace(/\s+/g, '_'),
        description: `${d.chunk_count} chunks`,
      })),
    [documents]
  );

  const promptCommands = useMemo<PromptBarCommand[]>(
    () =>
      slashPresets.map((p) => ({
        key: p.id,
        name: p.command,
        description: p.description || p.prompt.slice(0, 44),
      })),
    [slashPresets]
  );

  const statusLine = useMemo(() => {
    const parts: string[] = [activeWorkspaceName];
    if (documents.length > 0) {
      parts.push(
        ragEnabled
          ? `${documents.length} doc${documents.length === 1 ? '' : 's'} active`
          : `${documents.length} docs paused`
      );
    } else if (executionMode === 'local') {
      parts.push('On-device private');
    }
    return parts.join(' · ');
  }, [activeWorkspaceName, documents.length, ragEnabled, executionMode]);

  return (
    <div className="flex h-full flex-col bg-[#050507] text-[#F4F4F5]">
      {/* Whisper Minimal Top Bar */}
      <header className="flex shrink-0 items-center justify-between px-4 pt-[max(12px,var(--safe-top))] pb-2">
        <button
          type="button"
          onClick={() => {
            onHaptic('tick');
            onOpenHistory();
          }}
          aria-label="Open drawer"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#D4D4D8] transition-colors hover:bg-white/[0.06] active:scale-95">
          <IconifyIcon name="menu" className="h-5 w-5" />
        </button>

        {/* Center Floating Model & Thinking Popover (Gemini / Grok clarity) */}
        <ModelPickerPopover
          executionMode={executionMode}
          autoRoutingEnabled={autoRoutingEnabled}
          reasoningEffort={reasoningEffort}
          activeModelId={activeModelId}
          models={models}
          remoteConfig={remoteConfig}
          remoteConfigsByProvider={remoteConfigsByProvider}
          onSetExecutionMode={(mode) => onSetExecutionMode?.(mode)}
          onSetAutoRoutingEnabled={(enabled) => onSetAutoRoutingEnabled?.(enabled)}
          onSetReasoningEffort={(eff) => onSetReasoningEffort?.(eff)}
          onSelectLocalModel={(id) => {
            onSelectLocalModel?.(id);
            onSelectModel?.(id);
          }}
          onSelectRemoteProvider={(id) => onSelectRemoteProvider?.(id)}
          onOpenSettingsTab={(tab) => {
            if (onOpenSettingsTab) onOpenSettingsTab(tab);
            else onNavigate('models');
          }}
          onHaptic={(type) => onHaptic(type)}
          trigger={
            <button
              type="button"
              onClick={() => onHaptic('tick')}
              className="inline-flex max-w-[58vw] items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 py-1.5 text-[13px] font-medium text-[#F4F4F5] transition-colors hover:bg-white/[0.09] active:scale-[0.98]">
              <span className="truncate">{currentProviderLabel}</span>
              <IconifyIcon name="chevronDown" className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
            </button>
          }
        />

        <button
          type="button"
          onClick={() => {
            onHaptic('tick');
            if (onOpenSettingsTab) onOpenSettingsTab('main');
            else onNavigate('models');
          }}
          aria-label="Open Settings"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5] active:scale-95">
          <IconifyIcon name="settings" className="h-[19px] w-[19px]" />
        </button>
      </header>

      {/* Calm Spacious Hero Void */}
      <main className="flex flex-1 flex-col justify-between px-5 pt-6 pb-3">
        <div className="flex flex-1 flex-col items-center justify-center">
          <div className="relative mb-5 flex items-center justify-center">
            <div className="pointer-events-none absolute h-20 w-20 rounded-full bg-white/[0.035] blur-2xl" />
            <BrandMark
              size="md"
              className="!h-11 !w-11 !border-0 !bg-transparent"
            />
          </div>

          <Blur
            inView={false}
            delay={reducedMotion ? 0 : 0.05}
            transition={{ duration: reducedMotion ? 0 : 0.45 }}
            initialBlur={8}>
            <h1 className="text-center text-[27px] font-medium tracking-[-0.025em] text-[#F4F4F5]">
              What’s on your mind?
            </h1>
          </Blur>

          <p className="mt-2 text-center text-[13px] font-normal text-[#71717A]">
            {statusLine}
          </p>

          {isIndexingDocument ? (
            <p className="mt-4 text-[12px] text-[#A1A1AA]">
              Indexing document into workspace...
            </p>
          ) : null}
        </div>

        {/* Weightless Prompt Suggestions (Gemini / ChatGPT style, anchored cleanly above composer) */}
        <div className="mx-auto flex w-full max-w-[540px] flex-col gap-0.5 pb-1">
          {workspaceQuickPrompts.map((preset, idx) => {
            const iconName: IconifyName = idx === 0 ? 'file' : idx === 1 ? 'code' : 'sparkles';
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  onHaptic('selection');
                  onSendPrompt(preset.prompt);
                }}
                className="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-left text-[13.5px] font-normal text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-[#F4F4F5] active:scale-[0.99]">
                <IconifyIcon name={iconName} className="h-4 w-4 shrink-0 text-[#71717A]" />
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </main>

      {/* Sleek Bottom Capsule Composer */}
      <footer className="shrink-0 px-3.5 pt-2 pb-[max(14px,var(--safe-bottom))]">
        <div className="mx-auto w-full max-w-[540px]">
          <PromptBar
            placeholder={
              documents.length > 0 && ragEnabled
                ? `Ask ${activeWorkspaceName} docs or anything...`
                : 'Ask anything...'
            }
            sources={promptSources}
            commands={promptCommands}
            busy={isGenerating}
            pendingImage={pendingImage}
            draftStorageKey="infinity-draft-home"
            ragEnabled={ragEnabled}
            onToggleRag={onToggleRag}
            onOpenKnowledge={() => onOpenSettingsTab?.('knowledge')}
            onAttach={() => {
              onHaptic('tick');
              onAttachDocument();
            }}
            onPickImage={(source) => {
              onHaptic('tick');
              onPickImage(source);
            }}
            onClearImage={onClearPendingImage}
            onDictate={onDictate}
            speechRecognition={speechRecognition}
            onStartListening={() => {
              onHaptic('tick');
              onStartListening?.();
            }}
            onStopListening={() => {
              onHaptic('tick');
              onStopListening?.();
            }}
            onFocusOrb={() => {
              onHaptic('selection');
              onNavigate('orb');
            }}
            onSend={(text, detail) => {
              onHaptic('selection');
              const withAttachments = detail.attachments.length
                ? `${text}\n\n[Attached: ${detail.attachments.join(', ')}]`.trim()
                : text;
              onSendPrompt(withAttachments, detail.model?.key);
            }}
            onStop={() => {
              onHaptic('tick');
              onStopGeneration();
            }}
          />
        </div>
      </footer>
    </div>
  );
}
