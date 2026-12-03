import { useState } from 'react';
import { ObsidianSwitch } from '@/components/animate-ui/components/radix/switch';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import type {
  DocumentRecord,
  WorkspaceChatMode,
  WorkspaceRecord,
} from '@/db/database';
import type { DomDeviceStats, DomModelItem, ShellScreen } from '@/dom/bridge/types';
import { ConfirmDialog } from '@/dom/overlays/ConfirmDialog';
import { KnowledgeSettingsPage } from '@/dom/screens/settings/KnowledgeSettingsPage';
import { MemorySettingsPage } from '@/dom/screens/settings/MemorySettingsPage';
import {
  LocalModelsSettingsPage,
  ProvidersSettingsPage,
} from '@/dom/screens/settings/ProvidersAndModelsPages';
import {
  SectionLabel,
  SettingsGroup,
  SettingsRow,
  SubPageHeader,
} from '@/dom/screens/settings/SettingsPrimitives';
import { WorkspaceSettingsPage } from '@/dom/screens/settings/WorkspaceSettingsPage';
import type {
  ExtractedMemoryCandidate,
  MemoryItem,
  MemoryScope,
} from '@/services/memoryService';
import type {
  PromptHistoryRecord,
  PromptVariableRecord,
} from '@/services/promptVariables';
import type { StoredChunkRow } from '@/services/rag/vectorSearch';
import {
  getProviderPreset,
  type ExecutionMode,
  type ReasoningEffort,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import type { SlashPresetRecord } from '@/services/slashCommands';

export type SettingsHubTab =
  | 'main'
  | 'providers'
  | 'local-models'
  | 'knowledge'
  | 'workspace'
  | 'memory'
  | 'privacy';

interface ModelHubViewProps {
  initialTab?: SettingsHubTab;
  onTabChange?: (tab: SettingsHubTab) => void;
  models: DomModelItem[];
  device: DomDeviceStats;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  activeModelId: string | null;
  localVisionReady: boolean;
  reasoningEffort: ReasoningEffort;
  autoRoutingEnabled: boolean;
  biometricLockEnabled: boolean;
  biometricAvailable: boolean;
  biometricLabel: string;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  documents: DocumentRecord[];
  ragEnabled: boolean;
  isIndexingDocument: boolean;
  memories: MemoryItem[];
  promptHistory: PromptHistoryRecord[];
  promptVariables: PromptVariableRecord[];
  slashPresets: SlashPresetRecord[];
  onNavigate: (screen: ShellScreen) => void;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSetReasoningEffort: (effort: ReasoningEffort) => void;
  onSetAutoRoutingEnabled: (enabled: boolean) => void;
  onSetBiometricLockEnabled: (enabled: boolean) => void;
  onWipeAllData: () => void;
  onSaveRemoteConfig: (config: RemoteProviderConfig) => void;
  onFetchRemoteModels: (
    baseUrl: string,
    apiKey?: string,
    providerId?: RemoteProviderId
  ) => void;
  onDownload: (modelId: string) => void;
  onPauseDownload: (modelId: string) => void;
  onResumeDownload: (modelId: string) => void;
  onCancelDownload: (modelId: string) => void;
  onLoad: (modelId: string) => void;
  onUnload: () => void;
  onDelete: (modelId: string) => void;
  onImportCustomModel: (url: string, name?: string) => void;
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
  onToggleRag: (enabled: boolean) => void;
  onAttachDocument: () => void;
  onAttachWebUrl: (url: string) => Promise<void>;
  onAttachNote: (title: string, content: string) => Promise<void>;
  onToggleDocumentPin: (docId: string, pinned: boolean) => void;
  onGetDocumentChunks: (docId: string) => Promise<StoredChunkRow[]>;
  onDeleteDocument: (docId: string) => void;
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
  onReopenOnboarding: () => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

const EFFORT_ITEMS: { id: ReasoningEffort; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

export function ModelHubView({
  initialTab = 'main',
  onTabChange,
  models,
  device,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider,
  remoteModels,
  activeModelId,
  localVisionReady,
  reasoningEffort,
  autoRoutingEnabled,
  biometricLockEnabled,
  biometricAvailable,
  biometricLabel,
  workspaces,
  activeWorkspaceId,
  documents,
  ragEnabled,
  isIndexingDocument,
  memories,
  promptHistory,
  promptVariables,
  slashPresets,
  onNavigate,
  onSetExecutionMode,
  onSetReasoningEffort,
  onSetAutoRoutingEnabled,
  onSetBiometricLockEnabled,
  onWipeAllData,
  onSaveRemoteConfig,
  onFetchRemoteModels,
  onDownload,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onLoad,
  onUnload,
  onDelete,
  onImportCustomModel,
  onSelectWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  onUpdateWorkspaceSettings,
  onDeletePromptHistory,
  onSavePromptVariable,
  onDeletePromptVariable,
  onToggleRag,
  onAttachDocument,
  onAttachWebUrl,
  onAttachNote,
  onToggleDocumentPin,
  onGetDocumentChunks,
  onDeleteDocument,
  onAddMemory,
  onUpdateMemory,
  onToggleMemoryScope,
  onExtractMemories,
  onDeleteMemory,
  onSaveSlashPreset,
  onDeleteSlashPreset,
  onReopenOnboarding,
  onHaptic,
}: ModelHubViewProps) {
  const [internalTab, setInternalTab] = useState<SettingsHubTab>(initialTab);
  const [wipeConfirmOpen, setWipeConfirmOpen] = useState(false);

  const subTab = onTabChange ? initialTab : internalTab;
  const setSubTab = (next: SettingsHubTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const activeLocal = models.find((m) => m.id === activeModelId) ?? null;
  const downloadedCount = models.filter((m) => m.isDownloaded).length;
  const activePreset = getProviderPreset(remoteConfig.providerId ?? 'ollama');

  const engineHeadline = autoRoutingEnabled
    ? 'Smart Auto Router'
    : executionMode === 'remote'
      ? `${activePreset.shortName}${remoteConfig.modelName ? ` · ${remoteConfig.modelName}` : ''}`
      : activeLocal
        ? activeLocal.name
        : 'No local model loaded';

  if (subTab === 'providers') {
    return (
      <ProvidersSettingsPage
        executionMode={executionMode}
        remoteConfig={remoteConfig}
        remoteConfigsByProvider={remoteConfigsByProvider}
        remoteModels={remoteModels}
        onBack={() => setSubTab('main')}
        onSetExecutionMode={onSetExecutionMode}
        onSaveRemoteConfig={onSaveRemoteConfig}
        onFetchRemoteModels={onFetchRemoteModels}
        onHaptic={onHaptic}
      />
    );
  }

  if (subTab === 'local-models') {
    return (
      <LocalModelsSettingsPage
        models={models}
        device={device}
        executionMode={executionMode}
        activeModelId={activeModelId}
        localVisionReady={localVisionReady}
        onBack={() => setSubTab('main')}
        onSetExecutionMode={onSetExecutionMode}
        onDownload={onDownload}
        onPauseDownload={onPauseDownload}
        onResumeDownload={onResumeDownload}
        onCancelDownload={onCancelDownload}
        onLoad={onLoad}
        onUnload={onUnload}
        onDelete={onDelete}
        onImportCustomModel={onImportCustomModel}
        onHaptic={onHaptic}
      />
    );
  }

  if (subTab === 'knowledge') {
    return (
      <KnowledgeSettingsPage
        workspaceName={activeWorkspace?.name ?? 'Personal'}
        documents={documents}
        ragEnabled={ragEnabled}
        isIndexingDocument={isIndexingDocument}
        onBack={() => setSubTab('main')}
        onToggleRag={onToggleRag}
        onAttachDocument={onAttachDocument}
        onAttachWebUrl={onAttachWebUrl}
        onAttachNote={onAttachNote}
        onToggleDocumentPin={onToggleDocumentPin}
        onGetDocumentChunks={onGetDocumentChunks}
        onDeleteDocument={onDeleteDocument}
        onHaptic={onHaptic}
      />
    );
  }

  if (subTab === 'workspace') {
    return (
      <WorkspaceSettingsPage
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        promptHistory={promptHistory}
        promptVariables={promptVariables}
        onBack={() => setSubTab('main')}
        onSelectWorkspace={onSelectWorkspace}
        onCreateWorkspace={onCreateWorkspace}
        onRenameWorkspace={onRenameWorkspace}
        onDeleteWorkspace={onDeleteWorkspace}
        onUpdateWorkspaceSettings={onUpdateWorkspaceSettings}
        onDeletePromptHistory={onDeletePromptHistory}
        onSavePromptVariable={onSavePromptVariable}
        onDeletePromptVariable={onDeletePromptVariable}
        onHaptic={onHaptic}
      />
    );
  }

  if (subTab === 'memory') {
    return (
      <MemorySettingsPage
        memories={memories}
        slashPresets={slashPresets}
        onBack={() => setSubTab('main')}
        onAddMemory={onAddMemory}
        onUpdateMemory={onUpdateMemory}
        onToggleMemoryScope={onToggleMemoryScope}
        onExtractMemories={onExtractMemories}
        onDeleteMemory={onDeleteMemory}
        onSaveSlashPreset={onSaveSlashPreset}
        onDeleteSlashPreset={onDeleteSlashPreset}
        onHaptic={onHaptic}
      />
    );
  }

  if (subTab === 'privacy') {
    return (
      <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
        <SubPageHeader title="Privacy & Storage" onBack={() => setSubTab('main')} />
        <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(24px,var(--safe-bottom))]">
          <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
            <SettingsGroup>
              <div className="space-y-1.5 p-4">
                <p className="text-[14.5px] font-semibold text-[#F4F4F5]">
                  Local-First Storage
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#71717A]">
                  All chats, vector embeddings, memories, and API keys live privately on this device. API keys are encrypted inside hardware-backed SecureStore.
                </p>
              </div>
              <SettingsRow
                icon={<IconifyIcon name="trash" className="h-4 w-4" />}
                title="Delete all local data"
                subtitle="Erase chats, docs, memories & API keys (keeps GGUF files)"
                destructive
                onClick={() => {
                  onHaptic('tick');
                  setWipeConfirmOpen(true);
                }}
              />
            </SettingsGroup>
          </div>
        </div>

        <ConfirmDialog
          open={wipeConfirmOpen}
          onOpenChange={setWipeConfirmOpen}
          title="Delete all local data?"
          description="Permanently deletes all chats, indexed workspace documents, memories, prompt presets, AI reports, and saved API keys from this device. Downloaded GGUF model files remain intact."
          confirmLabel="Delete everything"
          destructive
          onConfirm={() => {
            onHaptic('pulse');
            onWipeAllData();
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col bg-[#050507] text-[#F4F4F5]">
      <SubPageHeader
        title="Settings"
        onBack={() => {
          onHaptic('tick');
          onNavigate('home');
        }}
      />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-[max(28px,var(--safe-bottom))]">
        <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
          {/* Active Engine Summary + Thinking Effort */}
          <SettingsGroup>
            <div className="p-4">
              <p className="text-[11.5px] font-medium tracking-wide text-[#71717A]">
                ACTIVE ENGINE
              </p>
              <p className="mt-1 truncate text-[16px] font-semibold text-[#F4F4F5]">
                {engineHeadline}
              </p>
              <p className="mt-0.5 text-[12px] text-[#71717A]">
                Workspace: {activeWorkspace?.name ?? 'Personal'} ·{' '}
                {executionMode === 'remote' ? 'Cloud Endpoint' : 'Private On-Device'}
              </p>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] text-[#A1A1AA]">Thinking Depth</span>
                  <span className="text-[12px] capitalize text-[#71717A]">
                    {reasoningEffort}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#050507] p-1">
                  {EFFORT_ITEMS.map((item) => {
                    const active = reasoningEffort === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onHaptic('tick');
                          onSetReasoningEffort(item.id);
                        }}
                        className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                          active
                            ? 'bg-[#F4F4F5] text-[#050507]'
                            : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </SettingsGroup>

          {/* Group 1: Intelligence & Models */}
          <div>
            <SectionLabel>Models & Routing</SectionLabel>
            <SettingsGroup>
              <SettingsRow
                icon={<IconifyIcon name="key" className="h-4 w-4" />}
                title="Providers & API Keys"
                subtitle={
                  remoteConfig.modelName
                    ? `${activePreset.shortName} · ${remoteConfig.modelName}`
                    : 'OpenAI, Gemini, Anthropic, Groq, Ollama...'
                }
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('providers');
                }}
              />
              <SettingsRow
                icon={<IconifyIcon name="local" className="h-4 w-4" />}
                title="Offline Models"
                subtitle={`${downloadedCount} downloaded${
                  localVisionReady ? ' · Vision ready' : ''
                }`}
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('local-models');
                }}
              />
              <SettingsRow
                icon={<IconifyIcon name="sparkles" className="h-4 w-4" />}
                title="Smart Auto-Router"
                subtitle="Auto-pick local or cloud per task"
                rightSlot={
                  <ObsidianSwitch
                    checked={autoRoutingEnabled}
                    onCheckedChange={(v) => {
                      onHaptic('selection');
                      onSetAutoRoutingEnabled(v);
                    }}
                  />
                }
              />
            </SettingsGroup>
          </div>

          {/* Group 2: Knowledge & Personalization */}
          <div>
            <SectionLabel>Workspace & Knowledge</SectionLabel>
            <SettingsGroup>
              <SettingsRow
                icon={<IconifyIcon name="library" className="h-4 w-4" />}
                title="Knowledge Library"
                subtitle={`${documents.length} source${
                  documents.length === 1 ? '' : 's'
                } · ${ragEnabled ? 'RAG active' : 'RAG paused'}`}
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('knowledge');
                }}
              />
              <SettingsRow
                icon={<IconifyIcon name="sliders" className="h-4 w-4" />}
                title="Workspace & Prompt Tuning"
                subtitle={activeWorkspace?.name ?? 'Personal'}
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('workspace');
                }}
              />
              <SettingsRow
                icon={<IconifyIcon name="brain" className="h-4 w-4" />}
                title="Memory & Slash Commands"
                subtitle={`${memories.length} facts · ${slashPresets.length} /commands`}
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('memory');
                }}
              />
            </SettingsGroup>
          </div>

          {/* Group 3: Security & App */}
          <div>
            <SectionLabel>Security & Data</SectionLabel>
            <SettingsGroup>
              {biometricAvailable ? (
                <SettingsRow
                  icon={<IconifyIcon name="lock" className="h-4 w-4" />}
                  title={`App Lock (${biometricLabel})`}
                  subtitle="Require device unlock before opening chats"
                  rightSlot={
                    <ObsidianSwitch
                      checked={biometricLockEnabled}
                      onCheckedChange={(v) => {
                        onHaptic('selection');
                        onSetBiometricLockEnabled(v);
                      }}
                    />
                  }
                />
              ) : null}
              <SettingsRow
                icon={<IconifyIcon name="idea" className="h-4 w-4" />}
                title="Setup Guide"
                subtitle="Revisit initial setup & provider choice"
                onClick={() => {
                  onHaptic('tick');
                  onReopenOnboarding();
                }}
              />
              <SettingsRow
                icon={<IconifyIcon name="database" className="h-4 w-4" />}
                title="Privacy & Storage"
                subtitle="Manage local storage or erase all records"
                onClick={() => {
                  onHaptic('tick');
                  setSubTab('privacy');
                }}
              />
            </SettingsGroup>
          </div>
        </div>
      </div>
    </div>
  );
}
