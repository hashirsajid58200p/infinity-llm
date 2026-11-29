import React, { useEffect, useState } from 'react';
import {
  Brain,
  Check,
  FileText,
  FolderOpen,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/animate-ui/components/radix/sheet';
import { DEFAULT_SYSTEM_PROMPT } from '@/constants/prompts';
import type {
  ConversationRecord,
  DocumentRecord,
  WorkspaceRecord,
} from '@/db/database';
import type { MemoryItem, MemoryScope } from '@/services/memoryService';

interface HistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  documents: DocumentRecord[];
  memories: MemoryItem[];
  isIndexingDocument: boolean;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onUpdateWorkspaceSettings: (
    workspaceId: string,
    systemPrompt: string,
    temperature: number,
    ragTopK: number
  ) => void;
  onAttachDocument: () => void;
  onDeleteDocument: (docId: string) => void;
  onAddMemory: (content: string, scope: MemoryScope) => void;
  onDeleteMemory: (memoryId: string) => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

type DrawerTab = 'threads' | 'docs' | 'memory';

export function HistorySheet({
  open,
  onOpenChange,
  workspaces,
  activeWorkspaceId,
  documents,
  memories,
  isIndexingDocument,
  conversations,
  activeConversationId,
  onSelectWorkspace,
  onCreateWorkspace,
  onUpdateWorkspaceSettings,
  onAttachDocument,
  onDeleteDocument,
  onAddMemory,
  onDeleteMemory,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
}: HistorySheetProps) {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('threads');
  const [newWsName, setNewWsName] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState('');
  const [tempDraft, setTempDraft] = useState(0.7);
  const [topKDraft, setTopKDraft] = useState(4);
  const [promptSaved, setPromptSaved] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newMemoryText, setNewMemoryText] = useState('');
  const [memoryScope, setMemoryScope] = useState<MemoryScope>('workspace');
  const [addingMemory, setAddingMemory] = useState(false);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  useEffect(() => {
    setPromptDraft(activeWorkspace?.system_prompt ?? DEFAULT_SYSTEM_PROMPT);
    setTempDraft(activeWorkspace?.temperature ?? 0.7);
    setTopKDraft(activeWorkspace?.rag_top_k ?? 4);
    setPromptSaved(false);
  }, [
    activeWorkspace?.id,
    activeWorkspace?.system_prompt,
    activeWorkspace?.temperature,
    activeWorkspace?.rag_top_k,
  ]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="flex h-dvh w-[88vw] max-w-[360px] flex-col border-r border-white/[0.08] bg-[#0D0D10] p-0 text-[#F4F4F5]">
        <SheetHeader className="shrink-0 border-b border-white/[0.08] px-4 pb-3 pt-[var(--safe-top)] text-left">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="text-base font-semibold text-[#F4F4F5]">
              Workspaces
            </SheetTitle>
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onOpenChange(false);
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#F4F4F5] px-2.5 text-xs font-semibold text-[#050507] transition-colors hover:bg-white">
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              New chat
            </button>
          </div>
          <SheetDescription className="text-xs text-[#71717A]">
            Switch workspaces or manage threads, files, and memory.
          </SheetDescription>

          {/* Workspace Selector */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {workspaces.map((ws) => {
              const active = ws.id === activeWorkspaceId;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => onSelectWorkspace(ws.id)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-white/25 bg-white/15 text-[#F4F4F5]'
                      : 'border-white/[0.08] bg-[#16161B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}>
                  <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.65} />
                  {ws.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCreatingWs((prev) => !prev)}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-dashed border-white/15 px-2.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]">
              <Plus className="h-3 w-3" strokeWidth={1.75} />
              Workspace
            </button>
            <button
              type="button"
              onClick={() => setEditingPrompt((prev) => !prev)}
              className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs transition-colors ${
                editingPrompt
                  ? 'border-white/25 bg-white/10 text-[#F4F4F5]'
                  : 'border-white/[0.08] bg-[#16161B] text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}>
              <SlidersHorizontal className="h-3 w-3" strokeWidth={1.65} />
              Prompt
            </button>
          </div>

          {creatingWs && (
            <div className="mt-2 flex gap-1.5">
              <input
                type="text"
                placeholder="Workspace name"
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                className="min-h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#16161B] px-2.5 text-xs text-[#F4F4F5] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newWsName.trim()) {
                    onCreateWorkspace(newWsName.trim());
                    setNewWsName('');
                    setCreatingWs(false);
                  }
                }}
                className="min-h-9 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507]">
                Add
              </button>
            </div>
          )}

          {editingPrompt && (
            <div className="mt-2 flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#16161B] p-2.5">
              <span className="text-[11px] font-medium text-[#A1A1AA]">
                Workspace settings ({activeWorkspace?.name ?? 'Workspace'})
              </span>
              <textarea
                rows={3}
                value={promptDraft}
                onChange={(e) => {
                  setPromptDraft(e.target.value);
                  setPromptSaved(false);
                }}
                className="w-full resize-none rounded-lg border border-white/10 bg-[#0D0D10] p-2 text-xs leading-relaxed text-[#F4F4F5] outline-none focus:border-white/25"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-[#A1A1AA]">
                  <span className="flex justify-between tabular-nums">
                    <span>Temperature</span>
                    <span className="text-[#F4F4F5]">{tempDraft.toFixed(1)}</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1.5"
                    step="0.1"
                    value={tempDraft}
                    onChange={(e) => {
                      setTempDraft(Number(e.target.value));
                      setPromptSaved(false);
                    }}
                    className="w-full accent-[#F4F4F5]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#A1A1AA]">
                  <span className="flex justify-between tabular-nums">
                    <span>RAG top-K</span>
                    <span className="text-[#F4F4F5]">{topKDraft}</span>
                  </span>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    step="1"
                    value={topKDraft}
                    onChange={(e) => {
                      setTopKDraft(Number(e.target.value));
                      setPromptSaved(false);
                    }}
                    className="w-full accent-[#F4F4F5]"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPromptDraft(DEFAULT_SYSTEM_PROMPT);
                    setTempDraft(0.7);
                    setTopKDraft(4);
                    setPromptSaved(false);
                  }}
                  className="text-[11px] text-[#71717A] hover:text-[#F4F4F5]">
                  Reset default
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateWorkspaceSettings(
                      activeWorkspaceId,
                      promptDraft.trim() || DEFAULT_SYSTEM_PROMPT,
                      tempDraft,
                      topKDraft
                    );
                    setPromptSaved(true);
                    setTimeout(() => setPromptSaved(false), 1800);
                  }}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507]">
                  {promptSaved ? (
                    <>
                      <Check className="h-3 w-3" strokeWidth={2} />
                      Saved
                    </>
                  ) : (
                    'Save'
                  )}
                </button>
              </div>
            </div>
          )}
        </SheetHeader>

        {/* Drawer Tabs */}
        <div
          role="tablist"
          aria-label="Workspace sections"
          className="flex shrink-0 border-b border-white/[0.08] px-2">
          {(
            [
              { id: 'threads', label: `Threads (${conversations.length})` },
              { id: 'docs', label: `Docs (${documents.length})` },
              { id: 'memory', label: `Memory (${memories.length})` },
            ] as const
          ).map((t) => {
            const selected = drawerTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setDrawerTab(t.id)}
                className={`relative min-h-10 flex-1 tabular-nums text-xs font-medium transition-colors ${
                  selected ? 'text-[#F4F4F5]' : 'text-[#71717A] hover:text-[#A1A1AA]'
                }`}>
                {t.label}
                {selected && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#F4F4F5]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 pb-[var(--safe-bottom)]">
          {drawerTab === 'threads' && (
            <div className="flex flex-col gap-2">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isRenaming = renamingId === conv.id;
                return (
                  <div
                    key={conv.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
                      isActive
                        ? 'border-white/25 bg-white/[0.08]'
                        : 'border-white/[0.06] bg-[#16161B] hover:border-white/15'
                    }`}>
                    {isRenaming ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="min-h-8 min-w-0 flex-1 rounded-lg border border-white/20 bg-[#0D0D10] px-2 text-xs text-[#F4F4F5] outline-none"
                        />
                        <button
                          type="button"
                          aria-label="Save thread title"
                          onClick={() => {
                            if (renameDraft.trim()) {
                              onRename(conv.id, renameDraft.trim());
                            }
                            setRenamingId(null);
                          }}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F4F4F5] text-[#050507]">
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(conv.id);
                            onOpenChange(false);
                          }}
                          className="flex min-h-9 min-w-0 flex-1 items-center gap-2.5 text-left">
                          <MessageSquare
                            className="h-4 w-4 shrink-0 text-[#A1A1AA]"
                            strokeWidth={1.65}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-[#F4F4F5]">
                              {conv.title}
                            </div>
                            <div className="tabular-nums text-[11px] text-[#71717A]">
                              {new Date(conv.updated_at).toLocaleDateString()}
                            </div>
                          </div>
                        </button>
                        <div className="ml-1 flex shrink-0 items-center">
                          <button
                            type="button"
                            aria-label="Rename conversation"
                            onClick={() => {
                              setRenamingId(conv.id);
                              setRenameDraft(conv.title);
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-white/10 hover:text-[#F4F4F5]">
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.65} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete conversation"
                            onClick={() => onDelete(conv.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-red-500/15 hover:text-red-400">
                            <Trash2 className="h-4 w-4" strokeWidth={1.65} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {drawerTab === 'docs' && (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isIndexingDocument}
                onClick={onAttachDocument}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#16161B] text-xs font-medium text-[#F4F4F5] hover:bg-white/10 disabled:opacity-50">
                <Paperclip className="h-3.5 w-3.5" strokeWidth={1.65} />
                {isIndexingDocument ? 'Indexing file...' : 'Attach PDF, TXT, MD, or CSV'}
              </button>

              {documents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-[#71717A]">
                  No documents indexed in this workspace yet.
                </div>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#16161B] px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.65} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[#F4F4F5]">
                          {doc.filename}
                        </div>
                        <div className="tabular-nums text-[11px] text-[#71717A]">
                          {doc.chunk_count} chunks · {doc.embedding_mode}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.filename}`}
                      onClick={() => onDeleteDocument(doc.id)}
                      className="ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                      <Trash2 className="h-4 w-4" strokeWidth={1.65} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {drawerTab === 'memory' && (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setAddingMemory((prev) => !prev)}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#16161B] text-xs font-medium text-[#F4F4F5] hover:bg-white/10">
                <Brain className="h-3.5 w-3.5" strokeWidth={1.65} />
                {addingMemory ? 'Cancel' : 'Add memory'}
              </button>

              {addingMemory && (
                <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#16161B] p-3">
                  <input
                    type="text"
                    placeholder="Fact to remember"
                    value={newMemoryText}
                    onChange={(e) => setNewMemoryText(e.target.value)}
                    className="min-h-9 rounded-lg border border-white/10 bg-[#0D0D10] px-2.5 text-xs text-[#F4F4F5] outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-1">
                      {(['workspace', 'global'] as const).map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => setMemoryScope(sc)}
                          className={`min-h-8 rounded-lg px-2.5 text-xs capitalize ${
                            memoryScope === sc
                              ? 'bg-white/20 text-[#F4F4F5]'
                              : 'bg-white/5 text-[#71717A]'
                          }`}>
                          {sc}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (newMemoryText.trim()) {
                          onAddMemory(newMemoryText.trim(), memoryScope);
                          setNewMemoryText('');
                          setAddingMemory(false);
                        }
                      }}
                      className="min-h-8 rounded-lg bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507]">
                      Save
                    </button>
                  </div>
                </div>
              )}

              {memories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-[#71717A]">
                  No memories saved yet. Use /remember or add one above.
                </div>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#16161B] px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-[#E4E4E7]">{mem.content}</div>
                      <div className="mt-0.5 text-[11px] capitalize text-[#71717A]">
                        {mem.scope}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete memory"
                      onClick={() => onDeleteMemory(mem.id)}
                      className="ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                      <Trash2 className="h-4 w-4" strokeWidth={1.65} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
