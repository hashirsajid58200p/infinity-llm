import { useState } from 'react';
import {
  ChevronDown,
  FileText,
  Globe,
  Library,
  Paperclip,
  Pin,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { ObsidianSwitch } from '@/components/animate-ui/components/radix/switch';
import { AutoHeight } from '@/components/animate-ui/primitives/effects/auto-height';
import type { DocumentRecord } from '@/db/database';
import CountUp from '@/dom/components/CountUp';
import {
  SectionLabel,
  SettingsGroup,
  SettingsRow,
  SubPageHeader,
} from '@/dom/screens/settings/SettingsPrimitives';
import type { StoredChunkRow } from '@/services/rag/vectorSearch';

interface KnowledgeSettingsPageProps {
  workspaceName: string;
  documents: DocumentRecord[];
  ragEnabled: boolean;
  isIndexingDocument: boolean;
  onBack: () => void;
  onToggleRag: (enabled: boolean) => void;
  onAttachDocument: () => void;
  onAttachWebUrl: (url: string) => Promise<void>;
  onAttachNote: (title: string, content: string) => Promise<void>;
  onToggleDocumentPin: (docId: string, pinned: boolean) => void;
  onGetDocumentChunks: (docId: string) => Promise<StoredChunkRow[]>;
  onDeleteDocument: (docId: string) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function KnowledgeSettingsPage({
  workspaceName,
  documents,
  ragEnabled,
  isIndexingDocument,
  onBack,
  onToggleRag,
  onAttachDocument,
  onAttachWebUrl,
  onAttachNote,
  onToggleDocumentPin,
  onGetDocumentChunks,
  onDeleteDocument,
  onHaptic,
}: KnowledgeSettingsPageProps) {
  const [addMode, setAddMode] = useState<'none' | 'url' | 'note'>('none');
  const [urlInput, setUrlInput] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [inspectDocId, setInspectDocId] = useState<string | null>(null);
  const [chunks, setChunks] = useState<StoredChunkRow[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const toggleInspect = async (docId: string) => {
    onHaptic('tick');
    if (inspectDocId === docId) {
      setInspectDocId(null);
      return;
    }
    setInspectDocId(docId);
    setLoadingChunks(true);
    try {
      const loaded = await onGetDocumentChunks(docId);
      setChunks(loaded);
    } finally {
      setLoadingChunks(false);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader title="Knowledge Library" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          {/* Grounding Switch */}
          <SettingsGroup>
            <SettingsRow
              title="Cite Workspace Docs (RAG)"
              subtitle={`Active workspace: ${workspaceName}`}
              rightSlot={
                <ObsidianSwitch
                  checked={ragEnabled}
                  onCheckedChange={(v) => {
                    onHaptic('selection');
                    onToggleRag(v);
                  }}
                />
              }
            />
          </SettingsGroup>

          {/* Add Actions */}
          <div>
            <SectionLabel>Add Knowledge</SectionLabel>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isIndexingDocument}
                onClick={() => {
                  onHaptic('selection');
                  onAttachDocument();
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0D0D10] px-3 text-[12.5px] font-medium text-[#F4F4F5] transition-colors hover:bg-[#141418] disabled:opacity-50">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{isIndexingDocument ? 'Indexing...' : 'File'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onHaptic('tick');
                  setAddMode((m) => (m === 'url' ? 'none' : 'url'));
                }}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-3 text-[12.5px] font-medium transition-colors ${
                  addMode === 'url'
                    ? 'border-white/25 bg-[#F4F4F5] text-[#050507]'
                    : 'border-white/[0.08] bg-[#0D0D10] text-[#E4E4E7] hover:bg-[#141418]'
                }`}>
                <Globe className="h-3.5 w-3.5" />
                <span>Web URL</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onHaptic('tick');
                  setAddMode((m) => (m === 'note' ? 'none' : 'note'));
                }}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-3 text-[12.5px] font-medium transition-colors ${
                  addMode === 'note'
                    ? 'border-white/25 bg-[#F4F4F5] text-[#050507]'
                    : 'border-white/[0.08] bg-[#0D0D10] text-[#E4E4E7] hover:bg-[#141418]'
                }`}>
                <StickyNote className="h-3.5 w-3.5" />
                <span>Note</span>
              </button>
            </div>

            <AutoHeight deps={[addMode]}>
              {addMode === 'url' ? (
                <div className="mt-2.5 flex gap-2 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-3">
                  <input
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/article"
                    className="h-10 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none placeholder:text-[#52525B] focus:border-white/25"
                  />
                  <button
                    type="button"
                    disabled={isIndexingDocument || !urlInput.trim()}
                    onClick={() => {
                      const next = urlInput.trim();
                      if (!next) return;
                      onHaptic('stamp');
                      void onAttachWebUrl(next).then(() => {
                        setUrlInput('');
                        setAddMode('none');
                      });
                    }}
                    className="h-10 rounded-xl bg-[#F4F4F5] px-4 text-[12.5px] font-semibold text-[#050507] disabled:opacity-40">
                    Fetch
                  </button>
                </div>
              ) : null}

              {addMode === 'note' ? (
                <div className="mt-2.5 flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-3">
                  <input
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note title (optional)"
                    className="h-10 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none placeholder:text-[#52525B]"
                  />
                  <textarea
                    rows={3}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Paste text, specs, or reference notes..."
                    className="resize-none rounded-xl border border-white/[0.08] bg-[#050507] p-3 text-[13px] text-[#F4F4F5] outline-none placeholder:text-[#52525B]"
                  />
                  <button
                    type="button"
                    disabled={isIndexingDocument || !noteBody.trim()}
                    onClick={() => {
                      if (!noteBody.trim()) return;
                      onHaptic('stamp');
                      void onAttachNote(
                        noteTitle.trim() || 'Quick note',
                        noteBody.trim()
                      ).then(() => {
                        setNoteTitle('');
                        setNoteBody('');
                        setAddMode('none');
                      });
                    }}
                    className="h-10 rounded-xl bg-[#F4F4F5] text-[13px] font-semibold text-[#050507] disabled:opacity-40">
                    Save to Library
                  </button>
                </div>
              ) : null}
            </AutoHeight>
          </div>

          {/* Documents List */}
          <div>
            <SectionLabel>{`Indexed Sources (${documents.length})`}</SectionLabel>
            {documents.length === 0 ? (
              <div className="rounded-[22px] border border-white/[0.06] bg-[#0D0D10] px-5 py-8 text-center">
                <Library className="mx-auto mb-2 h-6 w-6 text-[#52525B]" strokeWidth={1.6} />
                <p className="text-[13.5px] font-medium text-[#D4D4D8]">No documents yet</p>
                <p className="mt-1 text-[12px] text-[#71717A]">
                  Add PDFs, Word docs, web articles, or notes to cite them automatically in chat.
                </p>
              </div>
            ) : (
              <SettingsGroup>
                {documents.map((doc) => {
                  const isPinned = doc.is_pinned === 1;
                  const isInspecting = inspectDocId === doc.id;
                  return (
                    <div key={doc.id} className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#D4D4D8]">
                          <FileText className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium text-[#F4F4F5]">
                            {doc.filename}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#71717A]">
                            <CountUp to={doc.chunk_count} duration={0.45} /> chunks ·{' '}
                            {doc.embedding_mode}
                          </p>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={isPinned ? 'Unpin document' : 'Pin document'}
                            onClick={() => {
                              onHaptic('selection');
                              onToggleDocumentPin(doc.id, !isPinned);
                            }}
                            className={`inline-grid h-8 w-8 place-items-center rounded-lg transition-colors ${
                              isPinned
                                ? 'bg-white/15 text-[#F4F4F5]'
                                : 'text-[#71717A] hover:bg-white/[0.06] hover:text-[#F4F4F5]'
                            }`}>
                            <Pin className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            aria-label="Inspect chunks"
                            onClick={() => void toggleInspect(doc.id)}
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#71717A] hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                            <ChevronDown
                              className={`h-4 w-4 transition-transform ${
                                isInspecting ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${doc.filename}`}
                            onClick={() => {
                              onHaptic('tick');
                              onDeleteDocument(doc.id);
                            }}
                            className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#71717A] hover:bg-red-500/15 hover:text-red-400">
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>

                      <AutoHeight deps={[isInspecting, chunks.length, loadingChunks]}>
                        {isInspecting ? (
                          <div className="mt-2.5 space-y-1.5 border-t border-white/[0.06] pt-2.5">
                            {loadingChunks ? (
                              <p className="text-[11.5px] text-[#71717A]">Loading excerpts...</p>
                            ) : (
                              chunks.slice(0, 6).map((ch) => (
                                <div
                                  key={ch.id}
                                  className="rounded-xl bg-[#141418] p-2.5 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                                  <span className="mr-1.5 font-medium text-[#71717A]">
                                    #{ch.chunk_index + 1}
                                  </span>
                                  {ch.content.slice(0, 200)}
                                  {ch.content.length > 200 ? '...' : ''}
                                </div>
                              ))
                            )}
                          </div>
                        ) : null}
                      </AutoHeight>
                    </div>
                  );
                })}
              </SettingsGroup>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
