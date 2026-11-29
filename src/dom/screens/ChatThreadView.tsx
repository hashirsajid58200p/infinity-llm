import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  FileText,
  Pencil,
  RotateCcw,
  Share2,
  Square,
  SquarePen,
  Trash2,
  Volume2,
  Waves,
  X,
} from 'lucide-react';

import { CopyButton } from '@/components/animate-ui/components/buttons/copy';
import { AutoHeight } from '@/components/animate-ui/primitives/effects/auto-height';
import type { DocumentRecord, MessageRecord, WorkspaceChatMode } from '@/db/database';
import type { DomModelItem, DomPendingImage, ShellScreen } from '@/dom/bridge/types';
import { BrandMark } from '@/dom/components/BrandMark';
import GradientASCII from '@/dom/components/GradientASCII';
import LatticeLoader from '@/dom/components/LatticeLoader';
import { MarkdownBody } from '@/dom/components/MarkdownBody';
import PromptBar, { type PromptBarModel, type PromptBarSource } from '@/dom/components/PromptBar';
import ThoughtLine from '@/dom/components/ThoughtLine';
import type { ExportFormat } from '@/services/exportService';
import type { RagCitation } from '@/services/rag/vectorSearch';
import {
  getProviderPreset,
  type ExecutionMode,
  type RemoteProviderConfig,
} from '@/services/remoteProvider';
import { SLASH_COMMAND_CATALOG } from '@/services/slashCommands';
import {
  parseMessageSegments,
  parseThinkBlocks,
  splitThinkingSteps,
} from '@/services/streamParser';

interface ChatThreadViewProps {
  messages: MessageRecord[];
  models: DomModelItem[];
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  activeModelId: string | null;
  activeWorkspaceName: string;
  workspaceChatMode: WorkspaceChatMode;
  documents: DocumentRecord[];
  isIndexingDocument: boolean;
  ragEnabled: boolean;
  isGenerating: boolean;
  streamingText: string;
  streamingThinking: string;
  pendingImage: DomPendingImage | null;
  chatError: string | null;
  reducedMotion: boolean;
  onNavigate: (screen: ShellScreen) => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
  onAttachDocument: () => void;
  onPickImage: () => void;
  onClearPendingImage: () => void;
  onDictate?: () => string | void | Promise<string | void>;
  onExportConversation: (format?: ExportFormat) => void;
  onToggleRag: (enabled: boolean) => void;
  onSelectModel?: (modelKey: string) => void;
  onSendPrompt: (text: string, selectedModelId?: string) => void;
  onEditMessageAndResend: (messageId: string, newContent: string) => void;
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
    <div className="mt-2.5 rounded-xl border border-white/[0.08] bg-[#0D0D10]/90 px-3 py-2">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-8 w-full items-center justify-between text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5]">
        <span className="inline-flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" strokeWidth={1.65} />
          Sources ({citations.length})
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.65}
        />
      </button>
      <AutoHeight deps={[open, citations.length]}>
        {open && (
          <div className="mt-2 flex flex-col gap-1.5 border-t border-white/[0.06] pt-2">
            {citations.map((cit, i) => (
              <div
                key={`${cit.documentId}-${cit.chunkIndex}`}
                className="rounded-lg bg-[#16161B] p-2.5 text-xs">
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

function AssistantBody({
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
}

export function ChatThreadView({
  messages,
  models,
  executionMode,
  remoteConfig,
  activeModelId,
  activeWorkspaceName,
  workspaceChatMode,
  documents,
  isIndexingDocument,
  ragEnabled,
  isGenerating,
  streamingText,
  streamingThinking,
  pendingImage,
  chatError,
  reducedMotion,
  onNavigate,
  onOpenHistory,
  onNewChat,
  onAttachDocument,
  onPickImage,
  onClearPendingImage,
  onDictate,
  onExportConversation,
  onToggleRag,
  onSelectModel,
  onSendPrompt,
  onEditMessageAndResend,
  onDeleteMessage,
  onRegenerateLast,
  onDismissError,
  onStop,
  onHaptic,
}: ChatThreadViewProps) {
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [liveBg, setLiveBg] = useState(!reducedMotion);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const chatModels = models.filter((m) => m.role !== 'embedding');
  const remotePreset = getProviderPreset(remoteConfig.providerId ?? 'ollama');

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore on platforms without speechSynthesis
      }
    };
  }, []);

  const toggleSpeak = (msgId: string, rawText: string) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      return;
    }
    onHaptic('selection');
    if (speakingMsgId === msgId) {
      synth.cancel();
      setSpeakingMsgId(null);
      return;
    }
    synth.cancel();
    const cleanText = parseThinkBlocks(rawText).content || rawText;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onend = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
    utterance.onerror = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
    setSpeakingMsgId(msgId);
    synth.speak(utterance);
  };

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

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, streamingThinking]);

  const headerModelLabel =
    executionMode === 'remote'
      ? `${remotePreset.shortName} · ${remoteConfig.modelName || 'Set model'}`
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
            colors={['#52525B', '#F4F4F5', '#D4D4D8', '#A1A1AA']}
            shape="horizon"
            characters=" =+xX0S8#@"
            cellSize={16}
            density={0.85}
            glyphOpacity={isEmpty ? 0.9 : 0.48}
            gradientOpacity={isEmpty ? 0.6 : 0.25}
            glow={isEmpty ? 0.25 : 0.1}
            flicker={0.2}
            softness={0.55}
            speed={isGenerating ? 1.15 : 0.55}
            dpr={1}
            mouseInteraction={false}
            clickEffect="none"
          />
          <div
            className={`absolute inset-0 transition-opacity duration-300 ${
              isEmpty
                ? 'bg-gradient-to-b from-[#050507]/45 via-transparent to-[#050507]/70'
                : 'bg-[#050507]/45'
            }`}
          />
        </div>
      )}

      {/* Gemini-style Top Bar */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#050507]/75 px-3 pb-2 pt-[var(--safe-top)] backdrop-blur-md">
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
              {headerModelLabel}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {!reducedMotion && (
            <button
              type="button"
              aria-label={liveBg ? 'Pause live background' : 'Play live background'}
              onClick={() => {
                onHaptic('selection');
                setLiveBg((v) => !v);
              }}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/[0.06] ${
                liveBg ? 'text-[#E4E4E7]' : 'text-[#71717A]'
              }`}>
              <Waves className="h-4 w-4" strokeWidth={1.65} />
            </button>
          )}
          {messages.length > 0 && (
            <div className="relative">
              <button
                type="button"
                aria-label="Export conversation"
                onClick={() => {
                  onHaptic('tick');
                  setExportMenuOpen((v) => !v);
                }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#E4E4E7] transition-colors hover:bg-white/[0.06]">
                <Share2 className="h-4 w-4" strokeWidth={1.65} />
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-11 z-40 flex min-w-[152px] flex-col rounded-xl border border-white/15 bg-[#121216] p-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportConversation('md');
                    }}
                    className="min-h-9 rounded-lg px-2.5 text-left text-xs text-[#F4F4F5] hover:bg-white/10">
                    Export Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportConversation('json');
                    }}
                    className="min-h-9 rounded-lg px-2.5 text-left text-xs text-[#E4E4E7] hover:bg-white/10">
                    Export JSON (.json)
                  </button>
                </div>
              )}
            </div>
          )}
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
        </div>
      </header>

      {/* Message Thread */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col gap-5">
          {isEmpty && (
            <div className="my-auto flex flex-col items-center gap-3 py-10 text-center">
              <BrandMark size="md" />
              <div className="text-sm font-medium text-[#F4F4F5]">{activeWorkspaceName}</div>
              <p className="max-w-[260px] text-xs leading-relaxed text-[#A1A1AA]">
                {documents.length > 0
                  ? `${documents.length} workspace document(s) indexed for RAG.`
                  : 'Send a message or type / for commands.'}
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
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        Save & resend
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="selectable-text max-w-[84%] rounded-2xl rounded-br-sm border border-white/[0.1] bg-[#18181D]/95 px-4 py-2.5 text-[15px] leading-relaxed text-[#F4F4F5]">
                      {msg.image_data_url && (
                        <img
                          src={msg.image_data_url}
                          alt="User attachment"
                          className="mb-2 max-h-56 w-full rounded-xl object-cover"
                        />
                      )}
                      {msg.content}
                    </div>
                    <div className="flex items-center gap-1">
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
                              setEditingMsgId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#71717A] hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                            <Pencil className="h-3 w-3" strokeWidth={1.65} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete message"
                            onClick={() => onDeleteMessage(msg.id)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                            <Trash2 className="h-3 w-3" strokeWidth={1.65} />
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div key={msg.id} className="flex items-start gap-3">
                <BrandMark size="sm" className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <AssistantBody rawContent={msg.content} isStreaming={false} />
                  {msg.citations && msg.citations.length > 0 && (
                    <SourcesExpander citations={msg.citations} />
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[#71717A]">
                    <span className="tabular-nums text-[11px]">
                      {typeof msg.duration_ms === 'number' && msg.duration_ms > 0
                        ? `${(msg.duration_ms / 1000).toFixed(1)}s`
                        : null}
                      {typeof msg.duration_ms === 'number' &&
                      msg.duration_ms > 0 &&
                      typeof msg.tokens_per_sec === 'number' &&
                      msg.tokens_per_sec > 0
                        ? ' · '
                        : null}
                      {typeof msg.tokens_per_sec === 'number' && msg.tokens_per_sec > 0
                        ? `${msg.tokens_per_sec.toFixed(1)} tok/s`
                        : !msg.duration_ms
                          ? msg.model_id ?? 'Assistant'
                          : null}
                    </span>
                    <CopyButton
                      content={msg.content}
                      size="xs"
                      variant="ghost"
                      className="text-[#71717A] hover:text-[#F4F4F5]"
                    />
                    {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                      <button
                        type="button"
                        aria-label={speakingMsgId === msg.id ? 'Stop reading' : 'Read aloud'}
                        onClick={() => toggleSpeak(msg.id, msg.content)}
                        className="inline-flex min-h-7 items-center gap-1 rounded-md px-1.5 text-[11px] text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                        {speakingMsgId === msg.id ? (
                          <Square className="h-3 w-3 text-[#F4F4F5]" strokeWidth={1.75} />
                        ) : (
                          <Volume2 className="h-3 w-3" strokeWidth={1.75} />
                        )}
                      </button>
                    )}
                    {!isGenerating && (
                      <button
                        type="button"
                        aria-label="Delete message"
                        onClick={() => onDeleteMessage(msg.id)}
                        className="inline-flex min-h-7 items-center rounded-md px-1 text-[#71717A] transition-colors hover:bg-red-500/15 hover:text-red-400">
                        <Trash2 className="h-3 w-3" strokeWidth={1.65} />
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
                        <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                        <span>Regenerate</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          )}

          {isGenerating && (
            <div className="flex items-start gap-3">
              <BrandMark size="sm" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                {streamingText || streamingThinking ? (
                  <AssistantBody
                    rawContent={streamingText}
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
                    <span className="text-xs text-[#A1A1AA]">Thinking...</span>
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
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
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
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Bottom Composer */}
      <div className="relative z-10 shrink-0 bg-gradient-to-t from-[#050507] via-[#050507]/95 to-transparent px-3.5 pb-[var(--safe-bottom)] pt-2">
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-1.5">
          {documents.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onHaptic('selection');
                  onToggleRag(!ragEnabled);
                }}
                className={`min-h-7 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                  ragEnabled
                    ? 'border-white/20 bg-white/10 text-[#F4F4F5]'
                    : 'border-white/[0.08] bg-[#0D0D10] text-[#71717A]'
                }`}>
                RAG: {ragEnabled ? (workspaceChatMode === 'query' ? 'Query' : 'On') : 'Off'}
              </button>
            </div>
          )}

          <PromptBar
            placeholder={
              isIndexingDocument
                ? 'Indexing document...'
                : hasReadyEngine
                  ? 'Ask Infinity LLM...'
                  : 'Set up a provider or model'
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
            onStop={() => {
              onHaptic('tick');
              onStop();
            }}
          />
        </div>
      </div>
    </div>
  );
}
