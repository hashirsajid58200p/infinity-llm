import { useState } from 'react';
import { Brain, Check, Folder, Globe, Pencil, Sparkles, Terminal, Trash2 } from 'lucide-react';
import {
  SectionLabel,
  SettingsGroup,
  SubPageHeader,
} from '@/dom/screens/settings/SettingsPrimitives';
import type {
  ExtractedMemoryCandidate,
  MemoryItem,
  MemoryScope,
} from '@/services/memoryService';
import type { SlashPresetRecord } from '@/services/slashCommands';

interface MemorySettingsPageProps {
  memories: MemoryItem[];
  slashPresets: SlashPresetRecord[];
  onBack: () => void;
  onAddMemory: (content: string, scope: MemoryScope) => void;
  onUpdateMemory: (memoryId: string, content: string) => void;
  onToggleMemoryScope: (memoryId: string, nextScope: MemoryScope) => void;
  onExtractMemories: () => Promise<ExtractedMemoryCandidate[]>;
  onDeleteMemory: (memoryId: string) => void;
  onSaveSlashPreset: (input: {
    id?: string;
    command: string;
    prompt: string;
    description?: string;
  }) => Promise<void>;
  onDeleteSlashPreset: (id: string) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function MemorySettingsPage({
  memories,
  slashPresets,
  onBack,
  onAddMemory,
  onUpdateMemory,
  onToggleMemoryScope,
  onExtractMemories,
  onDeleteMemory,
  onSaveSlashPreset,
  onDeleteSlashPreset,
  onHaptic,
}: MemorySettingsPageProps) {
  const [newFact, setNewFact] = useState('');
  const [scope, setScope] = useState<MemoryScope>('global');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [candidates, setCandidates] = useState<ExtractedMemoryCandidate[]>([]);

  const [cmdInput, setCmdInput] = useState('');
  const [cmdPrompt, setCmdPrompt] = useState('');
  const [cmdDesc, setCmdDesc] = useState('');

  const handleExtract = async () => {
    onHaptic('tick');
    setExtracting(true);
    try {
      const list = await onExtractMemories();
      setCandidates(list);
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader title="Memory & Commands" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
          {/* AI Memory Section */}
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <SectionLabel>{`Remembered Facts (${memories.length})`}</SectionLabel>
              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtract()}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-3 py-1 text-[11.5px] font-medium text-[#E4E4E7] hover:bg-white/[0.1]">
                <Sparkles className="h-3 w-3" />
                <span>{extracting ? 'Scanning...' : 'Extract from chat'}</span>
              </button>
            </div>

            {candidates.length > 0 ? (
              <div className="mb-3 space-y-2 rounded-2xl border border-white/[0.1] bg-[#0D0D10] p-3">
                <p className="text-[11.5px] font-medium text-[#A1A1AA]">
                  Suggested from active chat
                </p>
                {candidates.map((c, idx) => (
                  <div
                    key={`${c.content}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#141418] px-3 py-2 text-xs">
                    <span className="flex-1 text-[#E4E4E7]">{c.content}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onAddMemory(c.content, c.scope);
                        setCandidates((prev) => prev.filter((_, j) => j !== idx));
                      }}
                      className="rounded-lg bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-semibold text-[#050507]">
                      Save
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <SettingsGroup>
              <div className="space-y-2.5 p-3.5">
                <div className="flex gap-2">
                  <input
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    placeholder="Add a personal preference or context..."
                    className="h-10 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none placeholder:text-[#52525B]"
                  />
                  <button
                    type="button"
                    disabled={!newFact.trim()}
                    onClick={() => {
                      if (!newFact.trim()) return;
                      onHaptic('stamp');
                      onAddMemory(newFact.trim(), scope);
                      setNewFact('');
                    }}
                    className="h-10 rounded-xl bg-[#F4F4F5] px-4 text-xs font-semibold text-[#050507] disabled:opacity-40">
                    Add
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className="text-[#71717A]">Scope:</span>
                  {(['global', 'workspace'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScope(s)}
                      className={`rounded-full px-2.5 py-0.5 capitalize transition-colors ${
                        scope === s
                          ? 'bg-white/15 text-[#F4F4F5]'
                          : 'text-[#71717A] hover:text-[#D4D4D8]'
                      }`}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {memories.length === 0 ? (
                <div className="px-4 py-6 text-center text-[12.5px] text-[#71717A]">
                  <Brain className="mx-auto mb-1.5 h-5 w-5 text-[#52525B]" />
                  Memories personalize replies across chats automatically.
                </div>
              ) : (
                memories.map((mem) => {
                  const isEditing = editingId === mem.id;
                  return (
                    <div key={mem.id} className="flex items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex gap-1.5">
                            <input
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="h-8 flex-1 rounded-lg border border-white/15 bg-[#050507] px-2.5 text-xs text-[#F4F4F5] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editDraft.trim()) onUpdateMemory(mem.id, editDraft.trim());
                                setEditingId(null);
                              }}
                              className="inline-grid h-8 w-8 place-items-center rounded-lg bg-[#F4F4F5] text-[#050507]">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-[13.5px] leading-snug text-[#F4F4F5]">
                              {mem.content}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleMemoryScope(
                                  mem.id,
                                  mem.scope === 'global' ? 'workspace' : 'global'
                                )
                              }
                              className="mt-1 inline-flex items-center gap-1 text-[11px] capitalize text-[#71717A] hover:text-[#D4D4D8]">
                              {mem.scope === 'global' ? (
                                <Globe className="h-3 w-3" />
                              ) : (
                                <Folder className="h-3 w-3" />
                              )}
                              {mem.scope}
                            </button>
                          </>
                        )}
                      </div>
                      {!isEditing ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(mem.id);
                              setEditDraft(mem.content);
                            }}
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#71717A] hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(mem.id)}
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </SettingsGroup>
          </div>

          {/* Custom /Commands */}
          <div>
            <SectionLabel>{`Slash Commands (${slashPresets.length})`}</SectionLabel>
            <SettingsGroup>
              <div className="space-y-2 p-3.5">
                <div className="flex gap-2">
                  <input
                    value={cmdInput}
                    onChange={(e) => setCmdInput(e.target.value)}
                    placeholder="/summarize"
                    className="h-9 w-32 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
                  />
                  <input
                    value={cmdDesc}
                    onChange={(e) => setCmdDesc(e.target.value)}
                    placeholder="Short label"
                    className="h-9 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={cmdPrompt}
                  onChange={(e) => setCmdPrompt(e.target.value)}
                  placeholder="Expanded prompt template..."
                  className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#050507] p-2.5 text-xs text-[#F4F4F5] outline-none"
                />
                <button
                  type="button"
                  disabled={!cmdInput.trim() || !cmdPrompt.trim()}
                  onClick={() => {
                    const normalized = cmdInput.trim().startsWith('/')
                      ? cmdInput.trim()
                      : `/${cmdInput.trim()}`;
                    void onSaveSlashPreset({
                      command: normalized,
                      prompt: cmdPrompt.trim(),
                      description: cmdDesc.trim() || undefined,
                    }).then(() => {
                      setCmdInput('');
                      setCmdDesc('');
                      setCmdPrompt('');
                    });
                  }}
                  className="h-9 w-full rounded-xl bg-white/10 text-xs font-medium text-[#F4F4F5] hover:bg-white/15 disabled:opacity-40">
                  Save Command Preset
                </button>
              </div>

              {slashPresets.map((preset) => (
                <div key={preset.id} className="flex items-center gap-3 px-4 py-3">
                  <Terminal className="h-4 w-4 shrink-0 text-[#71717A]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium text-[#F4F4F5]">
                      {preset.command}
                    </p>
                    <p className="truncate text-[11.5px] text-[#71717A]">
                      {preset.description || preset.prompt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSlashPreset(preset.id)}
                    className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </SettingsGroup>
          </div>
        </div>
      </div>
    </div>
  );
}
