import { useMemo, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/animate-ui/components/radix/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/animate-ui/components/radix/sheet';
import { AutoHeight } from '@/components/animate-ui/primitives/effects/auto-height';
import type { ConversationRecord, WorkspaceRecord } from '@/db/database';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import type { SettingsHubTab } from '@/dom/screens/ModelHubView';

interface HistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  documentsCount: number;
  memoriesCount: number;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  engineLabel?: string;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onOpenSettingsTab: (tab: SettingsHubTab) => void;
  onHaptic?: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function HistorySheet({
  open,
  onOpenChange,
  workspaces,
  activeWorkspaceId,
  documentsCount,
  memoriesCount,
  conversations,
  activeConversationId,
  engineLabel = 'Private Local Workspace',
  onSelectWorkspace,
  onCreateWorkspace,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onOpenSettingsTab,
  onHaptic,
}: HistorySheetProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [wsOpen, setWsOpen] = useState(false);
  const [creatingWs, setCreatingWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const jumpSettings = (tab: SettingsHubTab) => {
    onHaptic?.('tick');
    onOpenChange(false);
    onOpenSettingsTab(tab);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="flex h-full w-[min(340px,86vw)] flex-col border-r border-white/[0.07] bg-[#08080B] p-0 text-[#F4F4F5]">
        <SheetHeader className="sr-only">
          <SheetTitle>Navigation Drawer</SheetTitle>
          <SheetDescription>Workspaces, chats, and settings</SheetDescription>
        </SheetHeader>

        {/* Top Row: Brand + New Chat */}
        <div className="flex shrink-0 items-center justify-between px-4 pt-[max(14px,var(--safe-top))] pb-2">
          <span className="text-[19px] font-semibold tracking-tight text-[#F4F4F5]">
            Infinity
          </span>
          <button
            type="button"
            aria-label="New chat"
            onClick={() => {
              onHaptic?.('selection');
              onNewChat();
              onOpenChange(false);
            }}
            className="inline-grid h-9 w-9 place-items-center rounded-full text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#F4F4F5] active:scale-95">
            <IconifyIcon name="compose" className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Search Chats Pill */}
        <div className="shrink-0 px-4 pt-1 pb-2">
          <div className="flex h-10 items-center gap-2 rounded-full border border-white/[0.07] bg-[#101015] px-3.5">
            <IconifyIcon name="search" className="h-4 w-4 shrink-0 text-[#71717A]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="w-full bg-transparent text-[13px] text-[#F4F4F5] outline-none placeholder:text-[#71717A]"
            />
          </div>
        </div>

        {/* Clean Navigation Items + Workspace Switcher */}
        <div className="shrink-0 space-y-0.5 px-2.5 pt-1 pb-2">
          <button
            type="button"
            onClick={() => {
              onHaptic?.('tick');
              setWsOpen((v) => !v);
            }}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.05]">
            <span className="flex items-center gap-3">
              <IconifyIcon name="folder" className="h-4 w-4 text-[#A1A1AA]" />
              <span className="truncate">{activeWorkspace?.name ?? 'Personal'}</span>
            </span>
            <IconifyIcon
              name="chevronDown"
              className={`h-4 w-4 text-[#71717A] transition-transform ${
                wsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AutoHeight deps={[wsOpen, creatingWs, workspaces.length]}>
            {wsOpen ? (
              <div className="mx-2 mb-1 space-y-1 rounded-2xl border border-white/[0.06] bg-[#0D0D12] p-1.5">
                {workspaces.map((ws) => {
                  const selected = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        onHaptic?.('selection');
                        onSelectWorkspace(ws.id);
                        setWsOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[12.5px] transition-colors ${
                        selected
                          ? 'bg-white/[0.09] font-medium text-[#F4F4F5]'
                          : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#F4F4F5]'
                      }`}>
                      <span className="truncate">{ws.name}</span>
                      {selected ? <IconifyIcon name="check" className="h-3.5 w-3.5 text-[#F4F4F5]" /> : null}
                    </button>
                  );
                })}
                {creatingWs ? (
                  <div className="flex gap-1.5 pt-1">
                    <input
                      value={newWsName}
                      onChange={(e) => setNewWsName(e.target.value)}
                      placeholder="Workspace name"
                      className="h-8 flex-1 rounded-lg border border-white/10 bg-[#050507] px-2.5 text-xs text-[#F4F4F5] outline-none"
                    />
                    <button
                      type="button"
                      disabled={!newWsName.trim()}
                      onClick={() => {
                        if (!newWsName.trim()) return;
                        onCreateWorkspace(newWsName.trim());
                        setNewWsName('');
                        setCreatingWs(false);
                        setWsOpen(false);
                      }}
                      className="h-8 rounded-lg bg-[#F4F4F5] px-2.5 text-[11px] font-semibold text-[#050507] disabled:opacity-40">
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCreatingWs(true)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[12px] text-[#71717A] hover:text-[#F4F4F5]">
                    <IconifyIcon name="plus" className="h-3.5 w-3.5" />
                    <span>New workspace</span>
                  </button>
                )}
              </div>
            ) : null}
          </AutoHeight>

          <button
            type="button"
            onClick={() => jumpSettings('knowledge')}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.05]">
            <span className="flex items-center gap-3">
              <IconifyIcon name="library" className="h-4 w-4 text-[#A1A1AA]" />
              <span>Knowledge Library</span>
            </span>
            {documentsCount > 0 ? (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] tabular-nums text-[#A1A1AA]">
                {documentsCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => jumpSettings('workspace')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.05]">
            <IconifyIcon name="sliders" className="h-4 w-4 text-[#A1A1AA]" />
            <span>Prompt & Tuning</span>
          </button>

          <button
            type="button"
            onClick={() => jumpSettings('memory')}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.05]">
            <span className="flex items-center gap-3">
              <IconifyIcon name="brain" className="h-4 w-4 text-[#A1A1AA]" />
              <span>Memory & Commands</span>
            </span>
            {memoriesCount > 0 ? (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] tabular-nums text-[#A1A1AA]">
                {memoriesCount}
              </span>
            ) : null}
          </button>
        </div>

        {/* Conversations List */}
        <div className="mx-4 my-1 border-t border-white/[0.06]" />
        <div className="px-4 pt-2 pb-1">
          <p className="text-[11.5px] font-medium tracking-wide text-[#71717A]">
            Recents
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-1">
          {filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <IconifyIcon name="sparkles" className="mb-2 h-5 w-5 text-[#3F3F46]" />
              <p className="text-[12.5px] text-[#71717A]">
                {searchQuery ? 'No matching conversations' : 'No saved chats yet'}
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredConversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isEditing = editingId === conv.id;

                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 transition-colors ${
                      isActive ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                    }`}>
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1.5">
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && editTitle.trim()) {
                              onRename(conv.id, editTitle.trim());
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="h-7 flex-1 rounded-lg border border-white/15 bg-[#050507] px-2 text-xs text-[#F4F4F5] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editTitle.trim()) onRename(conv.id, editTitle.trim());
                            setEditingId(null);
                          }}
                          className="inline-grid h-7 w-7 place-items-center rounded-lg bg-[#F4F4F5] text-[#050507]">
                          <IconifyIcon name="check" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic?.('tick');
                            onSelect(conv.id);
                            onOpenChange(false);
                          }}
                          className="min-w-0 flex-1 text-left">
                          <p
                            className={`truncate text-[13.5px] ${
                              isActive
                                ? 'font-medium text-[#F4F4F5]'
                                : 'text-[#D4D4D8]'
                            }`}>
                            {conv.title}
                          </p>
                        </button>
                        {isActive ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label="Chat options"
                                className="inline-grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#F4F4F5]">
                                <IconifyIcon name="moreH" className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-[150px]">
                              <DropdownMenuItem
                                onSelect={() => {
                                  setEditingId(conv.id);
                                  setEditTitle(conv.title);
                                }}>
                                <IconifyIcon name="compose" className="h-3.5 w-3.5" />
                                <span>Rename</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => {
                                  onHaptic?.('tick');
                                  onDelete(conv.id);
                                }}>
                                <IconifyIcon name="trash" className="h-3.5 w-3.5" />
                                <span>Delete</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Bottom Settings & Status Bar (Gemini/ChatGPT style) */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] bg-[#08080B] px-4 pt-3 pb-[max(14px,var(--safe-bottom))]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-xs font-semibold text-[#F4F4F5]">
              {activeWorkspace?.name?.[0]?.toUpperCase() ?? 'I'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-[#F4F4F5]">
                {activeWorkspace?.name ?? 'Personal'}
              </p>
              <p className="truncate text-[11px] text-[#71717A]">{engineLabel}</p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Open Settings"
            onClick={() => jumpSettings('main')}
            className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F5]">
            <IconifyIcon name="settings" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
