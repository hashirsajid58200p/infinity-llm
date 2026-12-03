import { useState } from 'react';
import { ChevronDown, FolderPlus, Minus, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/animate-ui/primitives/radix/collapsible';
import { DEFAULT_QUERY_REFUSAL_RESPONSE, DEFAULT_SYSTEM_PROMPT } from '@/constants/prompts';
import type { WorkspaceChatMode, WorkspaceRecord } from '@/db/database';
import {
  SectionLabel,
  SettingsGroup,
  SubPageHeader,
} from '@/dom/screens/settings/SettingsPrimitives';
import {
  SYSTEM_PROMPT_VARIABLE_CATALOG,
  type PromptHistoryRecord,
  type PromptVariableRecord,
} from '@/services/promptVariables';

interface WorkspaceSettingsPageProps {
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  promptHistory: PromptHistoryRecord[];
  promptVariables: PromptVariableRecord[];
  onBack: () => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (name: string) => void;
  onRenameWorkspace: (workspaceId: string, name: string) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onUpdateWorkspaceSettings: (
    workspaceId: string,
    systemPrompt: string,
    temperature: number,
    ragTopK: number,
    extra?: {
      chatMode?: WorkspaceChatMode;
      similarityThreshold?: number;
      historyWindow?: number;
      queryRefusalResponse?: string | null;
    }
  ) => void;
  onDeletePromptHistory: (id: string) => void;
  onSavePromptVariable: (key: string, value: string) => void;
  onDeletePromptVariable: (key: string) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

interface StepperRowProps {
  label: string;
  hint: string;
  valueLabel: string;
  onDec: () => void;
  onInc: () => void;
  disableDec: boolean;
  disableInc: boolean;
}

function StepperRow({
  label,
  hint,
  valueLabel,
  onDec,
  onInc,
  disableDec,
  disableInc,
}: StepperRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-[#E4E4E7]">{label}</p>
        <p className="text-[11px] text-[#71717A]">{hint}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 rounded-full border border-white/[0.08] bg-[#050507] p-1">
        <button
          type="button"
          onClick={onDec}
          disabled={disableDec}
          aria-label={`Decrease ${label}`}
          className="inline-grid h-7 w-7 place-items-center rounded-full text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#F4F4F5] disabled:opacity-30">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[42px] text-center text-[12.5px] font-medium tabular-nums text-[#F4F4F5]">
          {valueLabel}
        </span>
        <button
          type="button"
          onClick={onInc}
          disabled={disableInc}
          aria-label={`Increase ${label}`}
          className="inline-grid h-7 w-7 place-items-center rounded-full text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#F4F4F5] disabled:opacity-30">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

const TEMP_PRESETS = [
  { value: 0.2, label: 'Precise' },
  { value: 0.7, label: 'Balanced' },
  { value: 1.1, label: 'Creative' },
] as const;

function WorkspaceEditorPanel({
  activeWs,
  promptHistory,
  promptVariables,
  onRenameWorkspace,
  onDeleteWorkspace,
  canDeleteWorkspace,
  onUpdateWorkspaceSettings,
  onDeletePromptHistory,
  onSavePromptVariable,
  onDeletePromptVariable,
  onHaptic,
}: {
  activeWs: WorkspaceRecord;
  promptHistory: PromptHistoryRecord[];
  promptVariables: PromptVariableRecord[];
  onRenameWorkspace: (workspaceId: string, name: string) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  canDeleteWorkspace: boolean;
  onUpdateWorkspaceSettings: WorkspaceSettingsPageProps['onUpdateWorkspaceSettings'];
  onDeletePromptHistory: (id: string) => void;
  onSavePromptVariable: (key: string, value: string) => void;
  onDeletePromptVariable: (key: string) => void;
  onHaptic: WorkspaceSettingsPageProps['onHaptic'];
}) {
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState(activeWs.name);
  const [systemPrompt, setSystemPrompt] = useState(
    activeWs.system_prompt || DEFAULT_SYSTEM_PROMPT
  );
  const [temperature, setTemperature] = useState(activeWs.temperature ?? 0.7);
  const [ragTopK, setRagTopK] = useState(activeWs.rag_top_k ?? 4);
  const [chatMode, setChatMode] = useState<WorkspaceChatMode>(activeWs.chat_mode ?? 'chat');
  const [threshold, setThreshold] = useState(activeWs.similarity_threshold ?? 0);
  const [historyWindow, setHistoryWindow] = useState(activeWs.history_window ?? 12);
  const [refusal, setRefusal] = useState(
    activeWs.query_refusal_response || DEFAULT_QUERY_REFUSAL_RESPONSE
  );
  const [varKey, setVarKey] = useState('');
  const [varVal, setVarVal] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const handleSave = () => {
    onHaptic('stamp');
    onUpdateWorkspaceSettings(activeWs.id, systemPrompt.trim(), temperature, ragTopK, {
      chatMode,
      similarityThreshold: threshold,
      historyWindow,
      queryRefusalResponse: refusal.trim() || null,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <>
      <SettingsGroup>
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            {renaming ? (
              <div className="flex flex-1 gap-2">
                <input
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  className="h-9 flex-1 rounded-xl border border-white/15 bg-[#050507] px-3 text-[13px] text-[#F4F4F5] outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = renameText.trim();
                    if (next) onRenameWorkspace(activeWs.id, next);
                    setRenaming(false);
                  }}
                  className="h-9 rounded-xl bg-[#F4F4F5] px-3 text-xs font-semibold text-[#050507]">
                  Save
                </button>
              </div>
            ) : (
              <>
                <span className="text-[14px] font-semibold text-[#F4F4F5]">
                  {activeWs.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Rename workspace"
                    onClick={() => {
                      setRenameText(activeWs.name);
                      setRenaming(true);
                    }}
                    className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#F4F4F5]">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {canDeleteWorkspace ? (
                    <button
                      type="button"
                      aria-label="Delete workspace"
                      onClick={() => {
                        onHaptic('tick');
                        onDeleteWorkspace(activeWs.id);
                      }}
                      className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#A1A1AA] hover:bg-red-500/15 hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[12px] font-medium text-[#A1A1AA]">
                System Instructions
              </label>
              <button
                type="button"
                onClick={() => setSystemPrompt(DEFAULT_SYSTEM_PROMPT)}
                className="inline-flex items-center gap-1 text-[11px] text-[#71717A] hover:text-[#F4F4F5]">
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
            <textarea
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="How the AI should behave in this workspace..."
              className="w-full resize-none rounded-2xl border border-white/[0.08] bg-[#050507] p-3 text-[13px] leading-relaxed text-[#F4F4F5] outline-none placeholder:text-[#52525B] focus:border-white/25"
            />
          </div>

          <div>
            <p className="mb-1.5 text-[12px] font-medium text-[#A1A1AA]">Response Mode</p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#050507] p-1">
              {(
                [
                  { id: 'chat', label: 'Conversational' },
                  { id: 'query', label: 'Strict Doc Query' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onHaptic('tick');
                    setChatMode(m.id);
                  }}
                  className={`rounded-lg py-2 text-[12px] font-medium transition-colors ${
                    chatMode === m.id
                      ? 'bg-[#F4F4F5] text-[#050507]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {chatMode === 'query' ? (
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                Fallback When No Docs Match
              </label>
              <input
                value={refusal}
                onChange={(e) => setRefusal(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-[12.5px] text-[#F4F4F5] outline-none"
              />
            </div>
          ) : null}

          <div className="space-y-3 border-t border-white/[0.06] pt-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#E4E4E7]">Creativity</span>
                <span className="text-[11.5px] tabular-nums text-[#71717A]">
                  Temp {temperature.toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#050507] p-1">
                {TEMP_PRESETS.map((preset) => {
                  const active = Math.abs(temperature - preset.value) < 0.15;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onHaptic('tick');
                        setTemperature(preset.value);
                      }}
                      className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#F4F4F5] text-[#050507]'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}>
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <StepperRow
              label="Knowledge Chunks"
              hint="Excerpts pulled per reply"
              valueLabel={`${ragTopK}`}
              disableDec={ragTopK <= 1}
              disableInc={ragTopK >= 12}
              onDec={() => {
                onHaptic('tick');
                setRagTopK((v) => Math.max(1, v - 1));
              }}
              onInc={() => {
                onHaptic('tick');
                setRagTopK((v) => Math.min(12, v + 1));
              }}
            />

            <StepperRow
              label="Memory Window"
              hint="Recent turns kept in context"
              valueLabel={`${historyWindow}`}
              disableDec={historyWindow <= 2}
              disableInc={historyWindow >= 32}
              onDec={() => {
                onHaptic('tick');
                setHistoryWindow((v) => Math.max(2, v - 2));
              }}
              onInc={() => {
                onHaptic('tick');
                setHistoryWindow((v) => Math.min(32, v + 2));
              }}
            />

            <StepperRow
              label="Min Relevance"
              hint="Minimum citation score"
              valueLabel={`${Math.round(threshold * 100)}%`}
              disableDec={threshold <= 0.01}
              disableInc={threshold >= 0.8}
              onDec={() => {
                onHaptic('tick');
                setThreshold((v) => Math.max(0, Number((v - 0.05).toFixed(2))));
              }}
              onInc={() => {
                onHaptic('tick');
                setThreshold((v) => Math.min(0.8, Number((v + 0.05).toFixed(2))));
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="h-11 w-full rounded-2xl bg-[#F4F4F5] text-[13.5px] font-semibold text-[#050507] transition-transform active:scale-[0.99]">
            {savedNotice ? 'Saved' : 'Save Workspace Settings'}
          </button>
        </div>
      </SettingsGroup>

      {/* Collapsible Prompt Variables & History */}
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <div className="overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#0D0D10]">
          <CollapsibleTrigger className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[13.5px] font-medium text-[#E4E4E7] hover:bg-white/[0.03]">
            <span>Prompt Variables & Past Prompts</span>
            <ChevronDown
              className={`h-4 w-4 text-[#71717A] transition-transform ${
                advancedOpen ? 'rotate-180' : ''
              }`}
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="border-t border-white/[0.06] px-4 py-3.5 space-y-4">
            <div>
              <p className="mb-2 text-[11.5px] text-[#71717A]">
                Insert built-in tokens into your system prompt:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SYSTEM_PROMPT_VARIABLE_CATALOG.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() =>
                      setSystemPrompt((p) => (p ? `${p} {${v.token}}` : `{${v.token}}`))
                    }
                    className="rounded-lg border border-white/[0.08] bg-[#141418] px-2.5 py-1 text-[11px] text-[#D4D4D8] hover:border-white/25">
                    {`{${v.token}}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[12px] font-medium text-[#A1A1AA]">Custom Variables</p>
              <div className="flex gap-2">
                <input
                  value={varKey}
                  onChange={(e) => setVarKey(e.target.value)}
                  placeholder="key"
                  className="h-9 w-28 rounded-xl border border-white/[0.08] bg-[#050507] px-2.5 text-xs text-[#F4F4F5] outline-none"
                />
                <input
                  value={varVal}
                  onChange={(e) => setVarVal(e.target.value)}
                  placeholder="value"
                  className="h-9 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-2.5 text-xs text-[#F4F4F5] outline-none"
                />
                <button
                  type="button"
                  disabled={!varKey.trim()}
                  onClick={() => {
                    onSavePromptVariable(varKey.trim(), varVal.trim());
                    setVarKey('');
                    setVarVal('');
                  }}
                  className="h-9 rounded-xl bg-white/10 px-3 text-xs font-medium text-[#F4F4F5] disabled:opacity-40">
                  Add
                </button>
              </div>
              {promptVariables.map((pv) => (
                <div
                  key={pv.key}
                  className="flex items-center justify-between rounded-xl bg-[#141418] px-3 py-2 text-xs">
                  <span className="truncate text-[#D4D4D8]">
                    {`{${pv.key}}`} = <span className="text-[#71717A]">{pv.value}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeletePromptVariable(pv.key)}
                    className="ml-2 text-[#71717A] hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {promptHistory.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium text-[#A1A1AA]">Saved Prompt Revisions</p>
                {promptHistory.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#141418] px-3 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSystemPrompt(item.prompt)}
                      className="min-w-0 flex-1 truncate text-left text-[#D4D4D8] hover:text-[#F4F4F5]">
                      {item.prompt}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePromptHistory(item.id)}
                      className="text-[#71717A] hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </CollapsibleContent>
        </div>
      </Collapsible>
    </>
  );
}

export function WorkspaceSettingsPage({
  workspaces,
  activeWorkspaceId,
  promptHistory,
  promptVariables,
  onBack,
  onSelectWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  onUpdateWorkspaceSettings,
  onDeletePromptHistory,
  onSavePromptVariable,
  onDeletePromptVariable,
  onHaptic,
}: WorkspaceSettingsPageProps) {
  const activeWs =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const [newWsName, setNewWsName] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader title="Workspace & Tuning" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          {/* Switch / Create Workspace */}
          <div>
            <SectionLabel>Active Workspace</SectionLabel>
            <div className="flex flex-wrap gap-2">
              {workspaces.map((ws) => {
                const selected = ws.id === activeWorkspaceId;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => {
                      onHaptic('selection');
                      onSelectWorkspace(ws.id);
                    }}
                    className={`rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors ${
                      selected
                        ? 'border-white/25 bg-[#F4F4F5] text-[#050507]'
                        : 'border-white/[0.08] bg-[#0D0D10] text-[#D4D4D8] hover:border-white/20'
                    }`}>
                    {ws.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setCreatingWs((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-white/[0.15] px-3 py-2 text-[12.5px] text-[#A1A1AA] hover:text-[#F4F4F5]">
                <FolderPlus className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
            </div>

            {creatingWs ? (
              <div className="mt-2.5 flex gap-2 rounded-2xl border border-white/[0.08] bg-[#0D0D10] p-2.5">
                <input
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder="Workspace name (e.g. Coding, Study)"
                  className="h-9 flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3 text-xs text-[#F4F4F5] outline-none"
                />
                <button
                  type="button"
                  disabled={!newWsName.trim()}
                  onClick={() => {
                    if (!newWsName.trim()) return;
                    onCreateWorkspace(newWsName.trim());
                    setNewWsName('');
                    setCreatingWs(false);
                  }}
                  className="h-9 rounded-xl bg-[#F4F4F5] px-3.5 text-xs font-semibold text-[#050507] disabled:opacity-40">
                  Create
                </button>
              </div>
            ) : null}
          </div>

          {activeWs ? (
            <WorkspaceEditorPanel
              key={activeWs.id}
              activeWs={activeWs}
              promptHistory={promptHistory}
              promptVariables={promptVariables}
              onRenameWorkspace={onRenameWorkspace}
              onDeleteWorkspace={onDeleteWorkspace}
              canDeleteWorkspace={workspaces.length > 1}
              onUpdateWorkspaceSettings={onUpdateWorkspaceSettings}
              onDeletePromptHistory={onDeletePromptHistory}
              onSavePromptVariable={onSavePromptVariable}
              onDeletePromptVariable={onDeletePromptVariable}
              onHaptic={onHaptic}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
