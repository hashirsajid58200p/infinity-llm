import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Braces } from 'lucide-react';

import { CopyButton } from '@/components/animate-ui/components/buttons/copy';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/animate-ui/components/radix/dropdown-menu';
import { AutoHeight } from '@/components/animate-ui/primitives/effects/auto-height';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import { ModelPickerPopover } from '@/dom/components/ModelPickerPopover';
import type {
  DocumentRecord,
  MessageFeedback,
  MessageRecord,
  WorkspaceChatMode,
} from '@/db/database';
import type {
  DomModelItem,
  DomPendingImage,
  DomSpeechRecognitionState,
  ShellScreen,
} from '@/dom/bridge/types';
import { BrandMark } from '@/dom/components/BrandMark';
import GradientASCII from '@/dom/components/GradientASCII';
import LatticeLoader from '@/dom/components/LatticeLoader';
import { MarkdownBody } from '@/dom/components/MarkdownBody';
import PromptBar, { type PromptBarSource } from '@/dom/components/PromptBar';
import ShinyText from '@/dom/components/ShinyText';
import ThoughtLine from '@/dom/components/ThoughtLine';
import {
  estimatePromptBudget,
  resolveContextWindowLimit,
} from '@/services/contextCompressor';
import type { ExportFormat } from '@/services/exportService';
import type { MemoryItem } from '@/services/memoryService';
import type { RagCitation } from '@/services/rag/vectorSearch';
import {
  getProviderPreset,
  type ExecutionMode,
  type ReasoningEffort,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import {
  buildMergedSlashCatalog,
  type SlashPresetRecord,
} from '@/services/slashCommands';
import {
  parseMessageSegments,
  parseThinkBlocks,
  splitThinkingSteps,
} from '@/services/streamParser';

interface ChatThreadViewProps {
  activeConversationId: string | null;
  messages: MessageRecord[];
  models: DomModelItem[];
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider?: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  activeModelId: string | null;
  autoRoutingEnabled?: boolean;
  reasoningEffort?: ReasoningEffort;
  activeWorkspaceName: string;
  workspaceSystemPrompt: string;
  workspaceHistoryWindow: number;
  workspaceChatMode: WorkspaceChatMode;
  memories: MemoryItem[];
  deviceTotalRamBytes: number | null;
  sharedIncomingText: string | null;
  onClearSharedIncomingText: () => void;
  slashPresets: SlashPresetRecord[];
  documents: DocumentRecord[];
  isIndexingDocument: boolean;
  ragEnabled: boolean;
  isGenerating: boolean;
  streamingText: string;
  streamingThinking: string;
  pendingImage: DomPendingImage | null;
  chatError: string | null;
  speakingMessageId: string | null;
  speechRecognition?: DomSpeechRecognitionState;
  reducedMotion: boolean;
  onNavigate: (screen: ShellScreen) => void;
  onOpenSettingsTab?: (
    tab: 'main' | 'providers' | 'local-models' | 'knowledge' | 'workspace' | 'memory' | 'privacy'
  ) => void;
  onSetExecutionMode?: (mode: ExecutionMode) => void;
  onSetAutoRoutingEnabled?: (enabled: boolean) => void;
  onSetReasoningEffort?: (effort: ReasoningEffort) => void;
  onSelectLocalModel?: (modelId: string) => void;
  onSelectRemoteProvider?: (providerId: RemoteProviderId) => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onAttachDocument: () => void;
  onPickImage: (source?: 'library' | 'camera') => void;
  onClearPendingImage: () => void;
  onDictate?: () => string | void | Promise<string | void>;
  onStartListening?: () => void;
  onStopListening?: () => void;
  onSpeakMessage: (messageId: string, text: string) => void;
  onStopSpeaking: () => void;
  onExportConversation: (format?: ExportFormat) => void;
  onToggleRag: (enabled: boolean) => void;
  onSelectModel?: (modelKey: string) => void;
  onSendPrompt: (text: string, selectedModelId?: string) => void;
  onEditMessageAndResend: (messageId: string, newContent: string) => void;
  onEditAssistantMessage: (messageId: string, newContent: string) => void;
  onContinueTruncatedMessage: (messageId: string) => void;
  onToggleMessageBookmark: (messageId: string, bookmarked: boolean) => void;
  onSetMessageFeedback: (messageId: string, feedback: MessageFeedback) => void;
  onReportAiOutput: (messageId: string, reason: string) => void;
  onForkConversation: (messageId: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onRegenerateLast: () => void;
  onDismissError: () => void;
  onStop: () => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

function SourcesExpander({ citations }: { citations: RagCitation[] }) {
  const [open, setOpen] = useState(false);
  if (citations.length === 0) return null;

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1 text-[11.5px] font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.07] hover:text-[#F4F4F5]">
        <IconifyIcon name="file" className="h-3 w-3" />
        <span>Sources ({citations.length})</span>
        <IconifyIcon
          name="chevronDown"
          className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AutoHeight deps={[open, citations.length]}>
        {open && (
          <div className="mt-2 flex flex-col gap-1.5 rounded-2xl border border-white/[0.07] bg-[#0D0D10]/90 p-2">
            {citations.map((cit, i) => (
              <div
                key={`${cit.documentId}-${cit.chunkIndex}`}
                className="rounded-xl bg-[#141418] p-2.5 text-xs">
                <div className="flex items-center justify-between tabular-nums text-[11px] text-[#E4E4E7]">
                  <span className="truncate">
                    [{i + 1}] {cit.filename} · chunk {cit.chunkIndex + 1}
                  </span>
                  <span className="ml-2 shrink-0 text-[#71717A]">{cit.score.toFixed(2)}</span>
                </div>
                <p className="mt-1 line-clamp-3 text-[#A1A1AA]">{cit.excerpt}</p>
              </div>
            ))}
          </div>
        )}
      </AutoHeight>
    </div>
  );
}

const AssistantBody = React.memo(function AssistantBody({
  rawContent,
  isStreaming,
  inFlightThinking,
}: {
  rawContent: string;
  isStreaming: boolean;
  inFlightThinking?: string;
}) {
  const parsed = parseThinkBlocks(rawContent);
  const effectiveThinking = inFlightThinking || parsed.thinking;
  const thinkingSteps = splitThinkingSteps(effectiveThinking);
  const segments = parseMessageSegments(parsed.content);

  return (
    <div className="flex flex-col gap-2.5">
      {thinkingSteps.length > 0 && (
        <ThoughtLine
          label="Reasoning..."
          doneLabel="Thought process"
          steps={thinkingSteps}
          working={isStreaming && (parsed.isThinkingInFlight || !parsed.content)}
          collapsible
          collapseOnSettle
          color="#A1A1AA"
          glyphColor="#E4E4E7"
          fontSize={12}
        />
      )}

      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <div
            key={`code-${idx}`}
            className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#0D0D10]">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#16161B] px-3 py-1.5">
              <span className="font-mono text-[11px] text-[#A1A1AA]">{seg.lang}</span>
              <CopyButton
                content={seg.code}
                size="xs"
                variant="ghost"
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              />
            </div>
            <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[#E4E4E7]">
              <code>{seg.code}</code>
            </pre>
          </div>
        ) : (
          <MarkdownBody
            key={`txt-${idx}`}
            content={seg.content}
            trailingCursor={isStreaming && idx === segments.length - 1}
          />
        )
      )}
    </div>
  );
});

function useSmoothedText(target: string, active: boolean, reducedMotion: boolean): string {
  const [visibleLen, setVisibleLen] = useState(0);
  const targetLenRef = useRef(0);

  useEffect(() => {
    targetLenRef.current = target.length;
  }, [target.length]);

  useEffect(() => {
    if (!active || reducedMotion) return undefined;
    let rafId = 0;
    const step = () => {
      setVisibleLen((prev) => {
        const dest = targetLenRef.current;
        if (dest === 0) return 0;
        if (prev >= dest) return dest;
        const remaining = dest - prev;
        const delta = remaining > 60 ? Math.ceil(remaining * 0.35) : remaining > 12 ? 3 : 1;
        return Math.min(dest, prev + delta);
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [active, reducedMotion]);

  if (!active || reducedMotion) return target;
  return target.slice(0, Math.min(visibleLen, target.length));
}

export function ChatThreadView({
  activeConversationId,
  messages,
  models,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider = {},
  activeModelId,
  autoRoutingEnabled = false,
  reasoningEffort = 'medium',
  activeWorkspaceName,
  workspaceSystemPrompt,
  workspaceHistoryWindow,
  workspaceChatMode,
  memories,
  deviceTotalRamBytes,
  sharedIncomingText,
  onClearSharedIncomingText,
  slashPresets,
  documents,
  isIndexingDocument,
  ragEnabled,
  isGenerating,
  streamingText,
  streamingThinking,
  pendingImage,
  chatError,
  speakingMessageId,
  speechRecognition,
  reducedMotion,
  onNavigate,
  onOpenSettingsTab,
  onSetExecutionMode,
  onSetAutoRoutingEnabled,
  onSetReasoningEffort,
  onSelectLocalModel,
  onSelectRemoteProvider,
  onOpenHistory,
  onNewChat,
  onAttachDocument,
  onPickImage,
  onClearPendingImage,
  onDictate,
  onStartListening,
  onStopListening,
  onSpeakMessage,
  onStopSpeaking,
  onExportConversation,
  onToggleRag,
  onSelectModel,
  onSendPrompt,
  onEditMessageAndResend,
  onEditAssistantMessage,
  onContinueTruncatedMessage,
  onToggleMessageBookmark,
  onSetMessageFeedback,
  onReportAiOutput,
  onForkConversation,
  onDeleteMessage,
  onRegenerateLast,
  onDismissError,
  onStop,
  onHaptic,
}: ChatThreadViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const smoothedStreamingText = useSmoothedText(streamingText, isGenerating, reducedMotion);
  const [liveBg, setLiveBg] = useState(!reducedMotion);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState<'user' | 'assistant'>('user');
  const [editDraft, setEditDraft] = useState('');
  const [reportingMsgId, setReportingMsgId] = useState<string | null>(null);
  const [expandedUserMsgId, setExpandedUserMsgId] = useState<string | null>(null);
  const [expandedActionsMsgId, setExpandedActionsMsgId] = useState<string | null>(null);
  const [liveDraft, setLiveDraft] = useState('');
  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const remotePreset = getProviderPreset(remoteConfig.providerId ?? 'ollama');
  const mergedCommands = buildMergedSlashCatalog(slashPresets);

  const contextLimit = resolveContextWindowLimit(
    executionMode,
    deviceTotalRamBytes,
    remoteConfig.providerId,
    remoteConfig.modelName
  );
  const tokenBudget = estimatePromptBudget({
    systemPrompt: workspaceSystemPrompt,
    memoriesBlock: memories.map((m) => m.content).join('\n'),
    ragContext: '',
    history: messages.map((m) => ({
      role: m.role,
      content: m.content,
      hasImage: Boolean(m.image_uri || m.image_data_url),
    })),
    pendingDraft: liveDraft,
    limitTokens: contextLimit,
    historyWindow: workspaceHistoryWindow,
  });

  const toggleSpeak = (msgId: string, rawText: string) => {
    onHaptic('selection');
    if (speakingMessageId === msgId) {
      onStopSpeaking();
      return;
    }
    onSpeakMessage(msgId, rawText);
  };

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

  useEffect(() => {
    isNearBottomRef.current = true;
    scrollEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [messages.length, reducedMotion]);

  useEffect(() => {
    if (!isGenerating || !isNearBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [isGenerating, smoothedStreamingText, streamingThinking]);

  const headerModelLabel = autoRoutingEnabled
    ? 'Auto Router'
    : executionMode === 'remote'
      ? remoteConfig.modelName?.trim() || remotePreset.shortName
      : activeModel
        ? activeModel.name.replace(' Instruct', '')
        : 'Select model';

  const hasReadyEngine =
    executionMode === 'remote' ? Boolean(remoteConfig.modelName.trim()) : Boolean(activeModel);

  const isEmpty = messages.length === 0 && !isGenerating;
  const lastAssistantId =
    [...messages].reverse().find((m) => m.role === 'assistant')?.id ?? null;

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#050507] text-[#F4F4F5]">
      {/* Theme-customized GradientASCII live canvas */}
      {liveBg && !reducedMotion && (
        <div className="pointer-events-none absolute inset-0 z-0">
          <GradientASCII
            colors={['#3F3F46', '#D4D4D8', '#A1A1AA', '#71717A']}
            shape="horizon"
            characters=" .:+*#"
            cellSize={18}
            density={0.65}
            glyphOpacity={isEmpty ? 0.36 : 0.14}
            gradientOpacity={isEmpty ? 0.28 : 0.12}
            glow={isEmpty ? 0.12 : 0.04}
            flicker={0.1}
            softness={0.65}
            speed={isGenerating ? 0.85 : 0.35}
            dpr={1}
            mouseInteraction={false}
            clickEffect="none"
          />
          <div
            className={`absolute inset-0 transition-opacity duration-300 ${
              isEmpty
                ? 'bg-gradient-to-b from-[#050507]/75 via-[#050507]/30 to-[#050507]/85'
                : 'bg-[#050507]/75'
            }`}
          />
        </div>
      )}

      {/* Clean Obsidian Silver Top Bar */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-2 bg-[#050507]/85 px-3 pt-[max(12px,var(--safe-top))] pb-2 backdrop-blur-xl">
        <button
          type="button"
          aria-label="Open workspaces and threads"
          onClick={() => {
            onHaptic('tick');
            onOpenHistory();
          }}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#D4D4D8] transition-colors hover:bg-white/[0.06] active:scale-95">
          <IconifyIcon name="menu" className="h-5 w-5" />
        </button>

        {/* Center Floating Model & Thinking Selector */}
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
              className="inline-flex max-w-[54vw] items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 py-1.5 text-[13px] font-medium text-[#F4F4F5] transition-colors hover:bg-white/[0.09] active:scale-[0.98]">
              <span className="truncate">{headerModelLabel}</span>
              <IconifyIcon name="chevronDown" className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
            </button>
          }
        />

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label="New chat"
            onClick={() => {
              onHaptic('tick');
              onNewChat();
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#D4D4D8] transition-colors hover:bg-white/[0.06] active:scale-95">
            <IconifyIcon name="compose" className="h-[18px] w-[18px]" />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Thread menu"
                onClick={() => onHaptic('tick')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                <IconifyIcon name="moreV" className="h-[18px] w-[18px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[210px]">
              {messages.length > 0 ? (
                <>
                  <DropdownMenuLabel>Export Chat</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => onExportConversation('md')}>
                    <IconifyIcon name="file" className="h-4 w-4" />
                    <span>Markdown (.md)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onExportConversation('pdf')}>
                    <IconifyIcon name="share" className="h-4 w-4" />
                    <span>PDF Document (.pdf)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onExportConversation('html')}>
                    <IconifyIcon name="globe" className="h-4 w-4" />
                    <span>Web Page (.html)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onExportConversation('json')}>
                    <Braces className="h-4 w-4" />
                    <span>JSON (.json)</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem
                onSelect={() => {
                  if (onOpenSettingsTab) onOpenSettingsTab('knowledge');
                  else onNavigate('models');
                }}>
                <IconifyIcon name="library" className="h-4 w-4" />
                <span>Knowledge Library ({documents.length})</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  if (onOpenSettingsTab) onOpenSettingsTab('workspace');
                  else onNavigate('models');
                }}>
                <IconifyIcon name="sliders" className="h-4 w-4" />
                <span>Workspace Settings</span>
              </DropdownMenuItem>
              {!reducedMotion ? (
                <DropdownMenuItem
                  onSelect={() => {
                    onHaptic('selection');
                    setLiveBg((v) => !v);
                  }}>
                  <IconifyIcon name="wave" className="h-4 w-4" />
                  <span>{liveBg ? 'Pause ambient aura' : 'Play ambient aura'}</span>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Message Thread */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
        }}
        className="relative z-10 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col gap-5">
          {isEmpty && (
            <div className="my-auto flex flex-col items-center gap-3 py-10 text-center">
              <BrandMark size="md" className="!h-10 !w-10 !border-0 !bg-transparent" />
              <div className="text-[16px] font-medium text-[#F4F4F5]">{activeWorkspaceName}</div>
              <p className="max-w-[260px] text-xs leading-relaxed text-[#71717A]">
                {documents.length > 0
                  ? `${documents.length} workspace document(s) indexed for RAG.`
                  : 'Ask anything or type / for commands.'}
              </p>
            </div>
          )}

          {messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex flex-col items-end gap-1">
                {editingMsgId === msg.id ? (
                  <div className="flex w-full max-w-[90%] flex-col gap-2 rounded-2xl border border-white/20 bg-[#18181D] p-3">
                    <textarea
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      autoFocus
                      className="w-full resize-none rounded-lg border border-white/10 bg-[#0D0D10] p-2 text-sm text-[#F4F4F5] outline-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingMsgId(null)}
                        className="min-h-8 rounded-lg border border-white/10 px-2.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]">
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!editDraft.trim() || isGenerating}
                        onClick={() => {
                          const next = editDraft.trim();
                          setEditingMsgId(null);
                          if (next) {
                            onHaptic('pulse');
                            onEditMessageAndResend(msg.id, next);
                          }
                        }}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507] disabled:opacity-45">
                        <IconifyIcon name="check" className="h-3.5 w-3.5" />
                        Save & resend
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      onClick={() => {
                        onHaptic('tick');
                        setExpandedUserMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      className="selectable-text max-w-[82%] cursor-pointer rounded-[22px] bg-[#16161B] px-4 py-2.5 text-[15px] leading-relaxed text-[#F4F4F5] transition-colors active:bg-[#1E1E25]">
                      {msg.image_data_url && (
                        <img
                          src={msg.image_data_url}
                          alt="User attachment"
                          className="mb-2 max-h-56 w-full rounded-xl object-cover"
                        />
                      )}
                      {msg.content}
                    </div>
                    <AutoHeight deps={[expandedUserMsgId === msg.id, isGenerating]}>
                      {expandedUserMsgId === msg.id && (
                        <div className="mt-1 flex items-center gap-1">
                          <CopyButton
                            content={msg.content}
                            size="xs"
                            variant="ghost"
                            className="text-[#71717A] hover:text-[#F4F4F5]"
                          />
                          {!isGenerating && (
                            <>
                              <button
                                type="button"
                                aria-label="Edit message"
                                onClick={() => {
                                  onHaptic('tick');
                                  setExpandedUserMsgId(null);
                                  setEditingMsgId(msg.id);
                                  setEditingRole('user');
                                  setEditDraft(msg.content);
                                }}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                                <IconifyIcon name="compose" className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete message"
                                onClick={() => onDeleteMessage(msg.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                                <IconifyIcon name="trash" className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </AutoHeight>
                  </>
                )}
              </div>
            ) : (
              <div key={msg.id} className="flex flex-col gap-1.5 px-1">
                <div className="min-w-0 flex-1">
                  {editingMsgId === msg.id && editingRole === 'assistant' ? (
                    <div className="flex flex-col gap-2 rounded-2xl border border-white/20 bg-[#18181D] p-3">
                      <textarea
                        rows={4}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        autoFocus
                        className="w-full resize-none rounded-lg border border-white/10 bg-[#0D0D10] p-2 text-sm text-[#F4F4F5] outline-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="min-h-8 rounded-lg border border-white/10 px-2.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]">
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!editDraft.trim()}
                          onClick={() => {
                            const next = editDraft.trim();
                            setEditingMsgId(null);
                            if (next) {
                              onHaptic('tick');
                              onEditAssistantMessage(msg.id, next);
                            }
                          }}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507] disabled:opacity-45">
                          <IconifyIcon name="check" className="h-3.5 w-3.5" />
                          Save edit
                        </button>
                      </div>
                    </div>
                  ) : (
                    <AssistantBody rawContent={msg.content} isStreaming={false} />
                  )}
                  {msg.citations && msg.citations.length > 0 && (
                    <SourcesExpander citations={msg.citations} />
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1 text-[#71717A]">
                    <CopyButton
                      content={msg.content}
                      size="xs"
                      variant="ghost"
                      className="text-[#71717A] hover:text-[#F4F4F5]"
                    />
                    <button
                      type="button"
                      aria-label={speakingMessageId === msg.id ? 'Stop reading' : 'Read aloud'}
                      onClick={() => toggleSpeak(msg.id, msg.content)}
                      className="inline-flex min-h-7 items-center gap-1 rounded-md px-1.5 text-[11px] text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                      {speakingMessageId === msg.id ? (
                        <IconifyIcon name="stop" className="h-3 w-3 text-[#F4F4F5]" />
                      ) : (
                        <IconifyIcon name="volume" className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {msg.id === lastAssistantId && !isGenerating && msg.is_truncated === 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onHaptic('selection');
                          onContinueTruncatedMessage(msg.id);
                        }}
                        className="inline-flex min-h-7 items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 text-[11px] font-medium text-[#F4F4F5] transition-colors hover:bg-white/15">
                        <span>Continue</span>
                      </button>
                    )}
                    {msg.id === lastAssistantId && !isGenerating && (
                      <button
                        type="button"
                        onClick={() => {
                          onHaptic('selection');
                          onRegenerateLast();
                        }}
                        className="inline-flex min-h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                        <IconifyIcon name="refresh" className="h-3 w-3" />
                        <span>Regenerate</span>
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="More message actions"
                      aria-expanded={expandedActionsMsgId === msg.id}
                      onClick={() => {
                        onHaptic('selection');
                        setExpandedActionsMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      className={`inline-flex min-h-7 items-center rounded-md px-1.5 transition-colors hover:bg-white/[0.06] ${
                        expandedActionsMsgId === msg.id || msg.is_bookmarked || msg.feedback
                          ? 'text-[#E4E4E7]'
                          : 'text-[#71717A] hover:text-[#F4F4F5]'
                      }`}>
                      <IconifyIcon name="moreH" className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <AutoHeight deps={[expandedActionsMsgId === msg.id, isGenerating]}>
                    {expandedActionsMsgId === msg.id && (
                      <div className="mt-2 flex flex-wrap items-center gap-1 rounded-2xl border border-white/[0.07] bg-[#0D0D10]/90 px-2.5 py-2 text-[11px]">
                        {(msg.duration_ms || msg.tokens_per_sec || msg.model_id) && (
                          <span className="mr-auto px-1.5 tabular-nums text-[11px] text-[#71717A]">
                            {msg.model_id ?? 'Assistant'}
                            {typeof msg.duration_ms === 'number' && msg.duration_ms > 0
                              ? ` · ${(msg.duration_ms / 1000).toFixed(1)}s`
                              : ''}
                            {typeof msg.tokens_per_sec === 'number' && msg.tokens_per_sec > 0
                              ? ` (${msg.tokens_per_sec.toFixed(1)} tok/s)`
                              : ''}
                            {msg.routed_note ? ` · ${msg.routed_note}` : ''}
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label="Thumbs up"
                          onClick={() =>
                            onSetMessageFeedback(msg.id, msg.feedback === 'up' ? null : 'up')
                          }
                          className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 transition-colors hover:bg-white/[0.06] ${
                            msg.feedback === 'up'
                              ? 'bg-white/10 text-[#F4F4F5]'
                              : 'text-[#71717A] hover:text-[#F4F4F5]'
                          }`}>
                          <IconifyIcon name="thumbsUp" className="h-3 w-3" />
                          <span>Helpful</span>
                        </button>
                        <button
                          type="button"
                          aria-label="Thumbs down"
                          onClick={() =>
                            onSetMessageFeedback(msg.id, msg.feedback === 'down' ? null : 'down')
                          }
                          className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 transition-colors hover:bg-white/[0.06] ${
                            msg.feedback === 'down'
                              ? 'bg-white/10 text-[#F4F4F5]'
                              : 'text-[#71717A] hover:text-[#F4F4F5]'
                          }`}>
                          <IconifyIcon name="thumbsDown" className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={msg.is_bookmarked ? 'Remove bookmark' : 'Bookmark message'}
                          onClick={() => onToggleMessageBookmark(msg.id, !msg.is_bookmarked)}
                          className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2 transition-colors hover:bg-white/[0.06] ${
                            msg.is_bookmarked
                              ? 'bg-white/10 text-[#F4F4F5]'
                              : 'text-[#71717A] hover:text-[#F4F4F5]'
                          }`}>
                          <IconifyIcon name="bookmark" className="h-3 w-3" />
                          <span>{msg.is_bookmarked ? 'Saved' : 'Save'}</span>
                        </button>
                        {!isGenerating && (
                          <>
                            <button
                              type="button"
                              aria-label="Fork thread from here"
                              onClick={() => {
                                onHaptic('selection');
                                setExpandedActionsMsgId(null);
                                onForkConversation(msg.id);
                              }}
                              className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                              <IconifyIcon name="branch" className="h-3 w-3" />
                              <span>Fork</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Edit reply"
                              onClick={() => {
                                onHaptic('tick');
                                setExpandedActionsMsgId(null);
                                setEditingMsgId(msg.id);
                                setEditingRole('assistant');
                                setEditDraft(msg.content);
                              }}
                              className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                              <IconifyIcon name="compose" className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Report output"
                              onClick={() =>
                                setReportingMsgId((prev) => (prev === msg.id ? null : msg.id))
                              }
                              className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                              <IconifyIcon name="flag" className="h-3 w-3" />
                              <span>Report</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Delete message"
                              onClick={() => {
                                setExpandedActionsMsgId(null);
                                onDeleteMessage(msg.id);
                              }}
                              className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[#71717A] transition-colors hover:bg-red-500/15 hover:text-red-400">
                              <IconifyIcon name="trash" className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </AutoHeight>
                  {reportingMsgId === msg.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D0D10] p-2 text-[11px]">
                      <span className="text-[#A1A1AA]">Report output:</span>
                      {(['Inaccurate', 'Harmful', 'Off-topic'] as const).map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => {
                            onReportAiOutput(msg.id, reason);
                            setReportingMsgId(null);
                          }}
                          className="rounded-lg border border-white/10 bg-[#16161B] px-2 py-1 text-[#E4E4E7] hover:bg-white/10">
                          {reason}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setReportingMsgId(null)}
                        className="ml-auto text-[#71717A] hover:text-[#F4F4F5]">
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {isGenerating && (
            <div className="px-1">
              <div className="min-w-0 flex-1">
                {smoothedStreamingText || streamingThinking ? (
                  <AssistantBody
                    rawContent={smoothedStreamingText}
                    isStreaming
                    inFlightThinking={streamingThinking}
                  />
                ) : (
                  <div className="flex items-center gap-2.5 py-1">
                    <LatticeLoader
                      status="working"
                      pattern="orbit"
                      grid={3}
                      color="#F4F4F5"
                      cellSize={3}
                      gap={2}
                      showTimer={false}
                      label=""
                    />
                    <ShinyText
                      text="Synthesizing response"
                      color="#71717A"
                      shineColor="#F4F4F5"
                      speed={1.8}
                      disabled={reducedMotion}
                      className="text-xs font-medium"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {chatError && !isGenerating && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" strokeWidth={1.75} />
              <div className="min-w-0 flex-1 leading-relaxed">{chatError}</div>
              <button
                type="button"
                onClick={() => {
                  onHaptic('selection');
                  onRegenerateLast();
                }}
                className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.08] px-2.5 text-[11px] font-medium text-[#F4F4F5] hover:bg-white/15">
                <IconifyIcon name="refresh" className="h-3 w-3" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => {
                  onHaptic('tick');
                  onDismissError();
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-200/80 hover:bg-white/10 hover:text-white">
                <IconifyIcon name="close" className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="relative z-10 shrink-0 bg-gradient-to-t from-[#050507] via-[#050507]/95 to-transparent px-3.5 pb-[var(--safe-bottom)] pt-2">
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-1.5">
          {tokenBudget.status !== 'ok' || workspaceChatMode === 'query' ? (
            <div className="flex items-center justify-between gap-2 px-1">
              {tokenBudget.status !== 'ok' ? (
                <span
                  className={`tabular-nums text-[11px] ${
                    tokenBudget.status === 'overflow' ? 'text-red-300' : 'text-amber-200/90'
                  }`}>
                  Context {tokenBudget.totalTokens}/{tokenBudget.limitTokens} tok
                  {tokenBudget.compressedCount > 0
                    ? ` · ${tokenBudget.compressedCount} compressed`
                    : ''}
                </span>
              ) : (
                <span />
              )}
              {workspaceChatMode === 'query' ? (
                <span className="text-[11px] text-[#71717A]">Query-only RAG mode</span>
              ) : null}
            </div>
          ) : null}

          <PromptBar
            key={`${activeConversationId ?? 'chat'}-${sharedIncomingText ? 'shared' : 'std'}`}
            draftStorageKey={activeConversationId ?? 'chat'}
            initialDraft={sharedIncomingText}
            onDraftChange={setLiveDraft}
            placeholder={
              isIndexingDocument
                ? 'Indexing document...'
                : hasReadyEngine
                  ? 'Ask anything...'
                  : 'Connect a model above'
            }
            sources={docSources}
            commands={mergedCommands}
            busy={isGenerating}
            pendingImage={pendingImage}
            ragEnabled={ragEnabled}
            onToggleRag={(next) => {
              onHaptic('selection');
              onToggleRag(next);
            }}
            onOpenKnowledge={() => {
              if (onOpenSettingsTab) onOpenSettingsTab('knowledge');
              else onNavigate('models');
            }}
            background="#0D0D10"
            color="#F4F4F5"
            menuBackground="#121216"
            radius={26}
            onAttach={() => {
              onHaptic('tick');
              onAttachDocument();
            }}
            onPickImage={(source) => {
              onHaptic('tick');
              onPickImage(source);
            }}
            onClearImage={() => {
              onHaptic('tick');
              onClearPendingImage();
            }}
            onDictate={onDictate}
            speechRecognition={speechRecognition}
            onStartListening={onStartListening}
            onStopListening={onStopListening}
            onFocusOrb={() => {
              onHaptic('pulse');
              onNavigate('orb');
            }}
            onSend={(text, detail) => {
              onHaptic('pulse');
              if (sharedIncomingText) onClearSharedIncomingText();
              onSendPrompt(text, detail.model?.key);
            }}
            onStop={() => {
              onHaptic('tick');
              onStop();
            }}
          />
          <p className="text-center text-[10px] text-[#52525B]/80">
            Verify important responses · Private workspace
          </p>
        </div>
      </div>
    </div>
  );
}
