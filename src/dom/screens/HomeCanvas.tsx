import React from 'react';
import {
  ChevronDown,
  Code2,
  FileText,
  ListChecks,
  SquarePen,
} from 'lucide-react';

import { ShimmeringText } from '@/components/animate-ui/primitives/texts/shimmering';
import type { DocumentRecord } from '@/db/database';
import type { DomModelItem, DomPendingImage, ShellScreen } from '@/dom/bridge/types';
import BlurText from '@/dom/components/BlurText';
import { BrandMark } from '@/dom/components/BrandMark';
import GradientASCII from '@/dom/components/GradientASCII';
import PromptBar, { type PromptBarModel, type PromptBarSource } from '@/dom/components/PromptBar';
import {
  getProviderPreset,
  type ExecutionMode,
  type RemoteProviderConfig,
} from '@/services/remoteProvider';
import { SLASH_COMMAND_CATALOG } from '@/services/slashCommands';
import { QUICK_PROMPT_PRESETS } from '@/theme/infinityTokens';

interface HomeCanvasProps {
  models: DomModelItem[];
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  activeModelId: string | null;
  loadingModelId: string | null;
  activeWorkspaceName: string;
  documents: DocumentRecord[];
  isIndexingDocument: boolean;
  isGenerating: boolean;
  pendingImage: DomPendingImage | null;
  reducedMotion: boolean;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onNavigate: (screen: ShellScreen) => void;
  onAttachDocument: () => void;
  onPickImage: () => void;
  onClearPendingImage: () => void;
  onDictate?: () => string | void | Promise<string | void>;
  onSelectModel?: (modelKey: string) => void;
  onSendPrompt: (text: string, selectedModelId?: string) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

const PRESET_ICONS = [FileText, Code2, ListChecks] as const;

export function HomeCanvas({
  models,
  executionMode,
  remoteConfig,
  activeModelId,
  loadingModelId,
  activeWorkspaceName,
  documents,
  isIndexingDocument,
  isGenerating,
  pendingImage,
  reducedMotion,
  onOpenHistory,
  onNewChat,
  onNavigate,
  onAttachDocument,
  onPickImage,
  onClearPendingImage,
  onDictate,
  onSelectModel,
  onSendPrompt,
  onHaptic,
}: HomeCanvasProps) {
  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const chatModels = models.filter((m) => m.role !== 'embedding');
  const remotePreset = getProviderPreset(remoteConfig.providerId ?? 'ollama');

  const promptModels: PromptBarModel[] =
    executionMode === 'remote' && remoteConfig.modelName
      ? [
          {
            key: `remote:${remoteConfig.modelName}`,
            name: remoteConfig.modelName,
            tag: remotePreset.shortName,
          },
          ...chatModels.map((m) => ({
            key: m.id,
            name: m.name.replace(' Instruct', ''),
            tag: m.isLoaded ? 'Active' : m.isDownloaded ? 'Ready' : `${m.ramRequiredGb}G`,
          })),
        ]
      : chatModels.map((m) => ({
          key: m.id,
          name: m.name.replace(' Instruct', ''),
          tag: m.isLoaded ? 'Active' : m.isDownloaded ? 'Ready' : `${m.ramRequiredGb}G`,
        }));

  const docSources: PromptBarSource[] = [
    {
      key: 'attach',
      name: isIndexingDocument ? 'Indexing doc...' : 'Attach local file',
      description: 'PDF, DOCX, XLSX, PPTX, TXT, MD',
      attach: true,
    },
    ...documents.map((doc) => ({
      key: doc.id,
      name: doc.filename,
      description: `${doc.chunk_count} chunks (${doc.embedding_mode})`,
    })),
  ];

  const activeSubLabel = loadingModelId
    ? 'Loading...'
    : executionMode === 'remote'
      ? `${remotePreset.shortName} · ${remoteConfig.modelName || 'Setup'}`
      : activeModel
        ? activeModel.name.replace(' Instruct', '')
        : 'Select model';

  const needsSetup =
    executionMode === 'remote' ? !remoteConfig.modelName.trim() : !activeModel && !loadingModelId;

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#050507] text-[#F4F4F5]">
      {!reducedMotion && (
        <div className="pointer-events-none absolute inset-0 z-0">
          <GradientASCII
            colors={['#52525B', '#F4F4F5', '#D4D4D8', '#A1A1AA']}
            shape="rise"
            characters=" =+xX0S8#@"
            cellSize={16}
            density={0.82}
            glyphOpacity={0.72}
            gradientOpacity={0.45}
            glow={0.18}
            flicker={0.18}
            softness={0.65}
            speed={0.55}
            dpr={1}
            mouseInteraction={false}
            clickEffect="none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050507] via-[#050507]/25 to-[#050507]/65" />
        </div>
      )}

      {/* Gemini-style Top Bar */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[var(--safe-top)]">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Open workspaces and threads"
            onClick={() => {
              onHaptic('tick');
              onOpenHistory();
            }}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#E4E4E7] transition-colors hover:bg-white/[0.06]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
              <path
                d="M4 9h16M4 15h12"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => {
              onHaptic('tick');
              onNavigate('models');
            }}
            className="inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.05]">
            <span className="text-[17px] font-medium tracking-tight text-[#F4F4F5]">
              Infinity
            </span>
            <span className="truncate text-sm font-normal text-[#A1A1AA]">
              {activeSubLabel}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="New chat"
            onClick={() => {
              onHaptic('tick');
              onNewChat();
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#E4E4E7] transition-colors hover:bg-white/[0.06]">
            <SquarePen className="h-[18px] w-[18px]" strokeWidth={1.65} />
          </button>

          <button
            type="button"
            aria-label="Providers and models"
            onClick={() => {
              onHaptic('tick');
              onNavigate('models');
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/[0.06]">
            <BrandMark size="md" className="h-8 w-8 rounded-full border-white/20" />
          </button>
        </div>
      </header>

      {/* Center Hero + Borderless Prompt Suggestions */}
      <main className="relative z-10 flex flex-1 flex-col justify-between overflow-y-auto px-6 py-4">
        <div className="my-auto flex flex-col items-center gap-4 text-center">
          <BrandMark
            size="md"
            className="h-12 w-12 border-0 bg-transparent p-0"
          />
          <h1 className="max-w-[300px] [text-wrap:balance] text-[clamp(1.65rem,1.3rem+1.6vw,2.1rem)] font-medium leading-[1.22] tracking-tight text-[#F4F4F5]">
            {reducedMotion ? (
              'What would you like to explore?'
            ) : (
              <BlurText
                text="What would you like to explore?"
                animateBy="words"
                direction="bottom"
                delay={45}
                stepDuration={0.35}
                trigger="load"
                color="#F4F4F5"
                className="justify-center"
              />
            )}
          </h1>
          <p className="text-xs text-[#71717A]">
            {isIndexingDocument ? (
              <ShimmeringText
                text="Indexing workspace document..."
                color="#71717A"
                shimmeringColor="#F4F4F5"
                duration={1.2}
              />
            ) : (
              <>
                {activeWorkspaceName}
                {documents.length > 0 ? ` · ${documents.length} docs` : ''}
              </>
            )}
          </p>
          {needsSetup && (
            <button
              type="button"
              onClick={() => {
                onHaptic('tick');
                onNavigate('models');
              }}
              className="mt-1 min-h-9 rounded-full border border-white/15 bg-[#131317]/90 px-4 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/30">
              Connect a provider or model
            </button>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-1 pb-2">
          {QUICK_PROMPT_PRESETS.map((preset, idx) => {
            const Icon = PRESET_ICONS[idx % PRESET_ICONS.length];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onHaptic('selection');
                  onSendPrompt(preset.prompt);
                }}
                className="flex min-h-11 w-full items-center gap-4 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.05]">
                <Icon className="h-[18px] w-[18px] shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                <span className="text-[14.5px] font-normal leading-snug text-[#E4E4E7]">
                  {preset.title}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* Bottom Gemini Pill Switcher + Composer */}
      <footer className="relative z-10 shrink-0 px-3.5 pb-[var(--safe-bottom)] pt-2">
        <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-full p-0.5">
            <span className="inline-flex min-h-8 items-center rounded-full bg-[#1C1C22] px-4 text-xs font-medium text-[#F4F4F5]">
              Chat
            </span>
            <button
              type="button"
              onClick={() => {
                onHaptic('pulse');
                onNavigate('orb');
              }}
              className="inline-flex min-h-8 items-center rounded-full px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]">
              Focus
            </button>
          </div>

          <PromptBar
            placeholder={
              isIndexingDocument
                ? 'Indexing document...'
                : 'Ask Infinity LLM...'
            }
            models={promptModels}
            defaultModel={
              executionMode === 'remote' && remoteConfig.modelName
                ? `remote:${remoteConfig.modelName}`
                : activeModelId ?? promptModels[0]?.key ?? ''
            }
            sources={docSources}
            commands={SLASH_COMMAND_CATALOG}
            busy={isGenerating}
            pendingImage={pendingImage}
            background="#131317"
            color="#F4F4F5"
            menuBackground="#18181D"
            radius={26}
            onAttach={() => {
              onHaptic('tick');
              onAttachDocument();
            }}
            onPickImage={() => {
              onHaptic('tick');
              onPickImage();
            }}
            onClearImage={() => {
              onHaptic('tick');
              onClearPendingImage();
            }}
            onDictate={onDictate}
            onSelectModel={(modelKey) => {
              onHaptic('selection');
              onSelectModel?.(modelKey);
            }}
            onFocusOrb={() => {
              onHaptic('pulse');
              onNavigate('orb');
            }}
            onSend={(text, detail) => {
              onHaptic('pulse');
              onSendPrompt(text, detail.model?.key);
            }}
          />
        </div>
      </footer>
    </div>
  );
}
