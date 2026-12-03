import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Device from 'expo-device';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { LocalModelSpec, MODEL_CATALOG } from '@/constants/models';
import {
  addMemoryRecord,
  clearConversationMessages,
  ConversationRecord,
  createConversation,
  createWorkspace,
  DEFAULT_WORKSPACE_ID,
  deleteConversation as dbDeleteConversation,
  deleteCustomModelRecord,
  deleteDocumentRecord,
  deleteMemoryRecord,
  deletePromptHistoryItem as dbDeletePromptHistoryItem,
  deletePromptVariable as dbDeletePromptVariable,
  deleteSlashPreset as dbDeleteSlashPreset,
  deleteWorkspace as dbDeleteWorkspace,
  DocumentRecord,
  type DocumentSourceType,
  forkConversationFromMessage,
  getSetting,
  initDatabase,
  listConversations,
  listCustomModels,
  listDocumentChunks,
  listMemories,
  listPromptHistory,
  listPromptVariables,
  listSlashPresets,
  listWorkspaceChunks,
  listWorkspaceDocuments,
  listWorkspaces,
  renameWorkspace as dbRenameWorkspace,
  saveCustomModel,
  saveIndexedDocument,
  setSetting,
  toggleDocumentPinned,
  toggleMemoryScope as dbToggleMemoryScope,
  updateConversationTitle,
  updateMemoryRecord as dbUpdateMemoryRecord,
  updateWorkspaceSettings as dbUpdateWorkspaceSettings,
  type WorkspaceSettingsPatch,
  updateWorkspaceSystemPrompt,
  upsertPromptVariable as dbUpsertPromptVariable,
  upsertSlashPreset as dbUpsertSlashPreset,
  wipeAllWorkspaceData,
  WorkspaceRecord,
} from '@/db/database';
import { parseCustomGgufUrl } from '@/services/deviceProfile';
import { llmService } from '@/services/llmService';
import type { MemoryItem, MemoryScope } from '@/services/memoryService';
import type { PromptHistoryRecord, PromptVariableRecord } from '@/services/promptVariables';
import type { SlashPresetRecord } from '@/services/slashCommands';
import {
  DEFAULT_REMOTE_CONFIG,
  type ExecutionMode,
  type ReasoningEffort,
  remoteProvider,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import {
  clearAllProviderApiKeys,
  hydrateAndMigrateRemoteSecrets,
  setProviderApiKey,
  stripApiKeyFromConfig,
  stripApiKeysFromMap,
} from '@/services/secureSecrets';
import {
  cancelModelDownload,
  deleteDownloadedModel,
  DownloadedModelInfo,
  downloadModel,
  listDownloadedModels,
  pauseModelDownload,
  resumeModelDownload,
} from '@/services/modelManager';
import {
  fetchAndParseWebUrl,
  type ParsedLocalDocument,
  parseRawNoteDocument,
  pickAndParseLocalDocument,
} from '@/services/rag/documentParser';
import { embeddingService } from '@/services/rag/embeddingService';
import { splitTextIntoChunks } from '@/services/rag/textSplitter';
import {
  buildRagSystemContext,
  extractHistoryCitationHints,
  type RagCitation,
  retrieveTopChunks,
  serializeEmbedding,
  type StoredChunkRow,
} from '@/services/rag/vectorSearch';

export interface DownloadState {
  progress: number;
  bytesWritten: number;
  totalBytes: number;
  isPaused: boolean;
}

interface AppContextValue {
  isReady: boolean;
  onboardingComplete: boolean;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  allModels: LocalModelSpec[];
  downloadedModels: Map<string, DownloadedModelInfo>;
  downloads: Record<string, DownloadState>;
  loadedModelId: string | null;
  loadingModelId: string | null;
  modelLoadProgress: number;
  localVisionReady: boolean;
  reasoningEffort: ReasoningEffort;
  autoRoutingEnabled: boolean;
  biometricLockEnabled: boolean;
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  documents: DocumentRecord[];
  memories: MemoryItem[];
  promptHistory: PromptHistoryRecord[];
  promptVariables: PromptVariableRecord[];
  slashPresets: SlashPresetRecord[];
  isIndexingDocument: boolean;
  ragEnabled: boolean;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  refreshModels: () => void;
  startModelDownload: (model: LocalModelSpec) => Promise<void>;
  pauseDownload: (modelId: string) => Promise<void>;
  resumeDownload: (model: LocalModelSpec) => Promise<void>;
  cancelDownload: (modelId: string) => void;
  removeModel: (model: LocalModelSpec) => Promise<void>;
  importCustomModel: (url: string, name?: string) => Promise<LocalModelSpec>;
  activateModel: (model: LocalModelSpec) => Promise<void>;
  unloadActiveModel: () => Promise<void>;
  selectConversation: (id: string | null) => void;
  startNewConversation: () => Promise<ConversationRecord>;
  clearActiveConversation: () => Promise<void>;
  removeConversation: (id: string) => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  forkConversation: (messageId: string) => Promise<ConversationRecord | null>;
  refreshConversations: () => Promise<void>;
  selectWorkspace: (id: string) => Promise<void>;
  createNewWorkspace: (name: string, systemPrompt?: string) => Promise<WorkspaceRecord>;
  renameWorkspace: (id: string, name: string) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  updateWorkspacePrompt: (id: string, systemPrompt: string) => Promise<void>;
  updateWorkspaceSettings: (
    id: string,
    systemPrompt: string,
    temperature: number,
    ragTopK: number,
    extra?: WorkspaceSettingsPatch
  ) => Promise<void>;
  deletePromptHistoryItem: (id: string) => Promise<void>;
  savePromptVariable: (key: string, value: string) => Promise<void>;
  deletePromptVariable: (key: string) => Promise<void>;
  saveSlashPreset: (input: {
    id?: string;
    command: string;
    prompt: string;
    description?: string;
  }) => Promise<SlashPresetRecord>;
  deleteSlashPreset: (id: string) => Promise<void>;
  attachDocumentToWorkspace: () => Promise<DocumentRecord | null>;
  attachWebUrlToWorkspace: (url: string) => Promise<DocumentRecord>;
  attachNoteToWorkspace: (title: string, content: string) => Promise<DocumentRecord>;
  toggleDocumentPin: (documentId: string, pinned: boolean) => Promise<void>;
  getDocumentChunks: (documentId: string) => Promise<StoredChunkRow[]>;
  removeDocumentFromWorkspace: (documentId: string) => Promise<void>;
  addMemory: (content: string, scope?: MemoryScope) => Promise<MemoryItem>;
  updateMemory: (memoryId: string, content: string) => Promise<void>;
  toggleMemoryScope: (memoryId: string, nextScope: MemoryScope) => Promise<void>;
  deleteMemory: (memoryId: string) => Promise<void>;
  setExecutionMode: (mode: ExecutionMode) => Promise<void>;
  saveRemoteConfig: (config: RemoteProviderConfig) => Promise<void>;
  fetchRemoteModels: (
    baseUrl: string,
    apiKey?: string,
    providerId?: RemoteProviderId
  ) => Promise<string[]>;
  completeOnboarding: () => Promise<void>;
  reopenOnboarding: () => Promise<void>;
  setRagEnabled: (enabled: boolean) => void;
  setReasoningEffort: (effort: ReasoningEffort) => Promise<void>;
  setAutoRoutingEnabled: (enabled: boolean) => Promise<void>;
  setBiometricLockEnabled: (enabled: boolean) => Promise<void>;
  wipeAllData: () => Promise<void>;
  retrieveRagForQuery: (
    query: string,
    recentHistory?: { role: string; content: string }[],
    maxContextChars?: number
  ) => Promise<{
    systemContext: string;
    citations: RagCitation[];
    queryModeNoMatch: boolean;
  }>;
}

const AppContext = createContext<AppContextValue | null>(null);

const ACTIVE_MODEL_SETTING_KEY = 'active_model_id';
const EXECUTION_MODE_KEY = 'execution_mode';
const REMOTE_CONFIG_KEY = 'remote_provider_config';
const REMOTE_CONFIGS_MAP_KEY = 'remote_configs_by_provider';
const ONBOARDING_COMPLETE_KEY = 'onboarding_completed';
const REASONING_EFFORT_KEY = 'reasoning_effort';
const AUTO_ROUTING_KEY = 'auto_routing_enabled';
const BIOMETRIC_LOCK_KEY = 'biometric_lock_enabled';
const EMBEDDER_MODEL_ID = 'all-minilm-l6-v2-q8';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [executionMode, setExecutionModeState] = useState<ExecutionMode>('local');
  const [remoteConfig, setRemoteConfig] = useState<RemoteProviderConfig>(DEFAULT_REMOTE_CONFIG);
  const [remoteConfigsByProvider, setRemoteConfigsByProvider] = useState<
    Partial<Record<RemoteProviderId, RemoteProviderConfig>>
  >({});
  const [remoteModels, setRemoteModels] = useState<string[]>([]);
  const [customModels, setCustomModels] = useState<LocalModelSpec[]>([]);
  const [downloadedModels, setDownloadedModels] = useState<Map<string, DownloadedModelInfo>>(
    () => new Map()
  );
  const [downloads, setDownloads] = useState<Record<string, DownloadState>>({});
  const [loadedModelId, setLoadedModelId] = useState<string | null>(null);
  const [loadingModelId, setLoadingModelId] = useState<string | null>(null);
  const [modelLoadProgress, setModelLoadProgress] = useState(0);
  const [localVisionReady, setLocalVisionReady] = useState(false);
  const [reasoningEffort, setReasoningEffortState] = useState<ReasoningEffort>('medium');
  const [autoRoutingEnabled, setAutoRoutingEnabledState] = useState(true);
  const [biometricLockEnabled, setBiometricLockEnabledState] = useState(false);

  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(DEFAULT_WORKSPACE_ID);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [promptHistory, setPromptHistory] = useState<PromptHistoryRecord[]>([]);
  const [promptVariables, setPromptVariables] = useState<PromptVariableRecord[]>([]);
  const [slashPresets, setSlashPresets] = useState<SlashPresetRecord[]>([]);
  const [isIndexingDocument, setIsIndexingDocument] = useState(false);
  const [ragEnabled, setRagEnabled] = useState(true);

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const allModels = useMemo(() => [...customModels, ...MODEL_CATALOG], [customModels]);

  const refreshModels = useCallback(() => {
    setDownloadedModels(listDownloadedModels([...customModels, ...MODEL_CATALOG]));
  }, [customModels]);

  const refreshConversations = useCallback(async () => {
    const rows = await listConversations(activeWorkspaceId);
    setConversations(rows);
  }, [activeWorkspaceId]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await initDatabase();
        const savedCustoms = await listCustomModels();
        const combinedCatalog = [...savedCustoms, ...MODEL_CATALOG];
        const downloaded = listDownloadedModels(combinedCatalog);
        const wsList = await listWorkspaces();
        const initialWsId = wsList[0]?.id ?? DEFAULT_WORKSPACE_ID;
        const [docs, mems, pHist, pVars, sPresets] = await Promise.all([
          listWorkspaceDocuments(initialWsId),
          listMemories(initialWsId),
          listPromptHistory(initialWsId),
          listPromptVariables(),
          listSlashPresets(),
        ]);
        const convs = await listConversations(initialWsId);
        const [
          savedModelId,
          savedMode,
          savedRemoteJson,
          savedRemoteMapJson,
          savedOnboarding,
          savedReasoningEffort,
          savedAutoRouting,
          savedBiometricLock,
        ] = await Promise.all([
          getSetting(ACTIVE_MODEL_SETTING_KEY),
          getSetting(EXECUTION_MODE_KEY),
          getSetting(REMOTE_CONFIG_KEY),
          getSetting(REMOTE_CONFIGS_MAP_KEY),
          getSetting(ONBOARDING_COMPLETE_KEY),
          getSetting(REASONING_EFFORT_KEY),
          getSetting(AUTO_ROUTING_KEY),
          getSetting(BIOMETRIC_LOCK_KEY),
        ]);

        if (!mounted) return;
        setOnboardingComplete(savedOnboarding === '1');
        if (
          savedReasoningEffort === 'off' ||
          savedReasoningEffort === 'low' ||
          savedReasoningEffort === 'medium' ||
          savedReasoningEffort === 'high'
        ) {
          setReasoningEffortState(savedReasoningEffort);
        }
        if (savedAutoRouting === '0') {
          setAutoRoutingEnabledState(false);
        }
        if (savedBiometricLock === '1') {
          setBiometricLockEnabledState(true);
        }
        if (savedMode === 'remote' || savedMode === 'local') {
          setExecutionModeState(savedMode);
        }
        let parsedActiveRemote: RemoteProviderConfig | null = null;
        if (savedRemoteJson) {
          try {
            parsedActiveRemote = {
              ...DEFAULT_REMOTE_CONFIG,
              ...(JSON.parse(savedRemoteJson) as RemoteProviderConfig),
            };
          } catch {
            // Keep default remote config if stored JSON is malformed
          }
        }
        let parsedMap: Partial<Record<RemoteProviderId, RemoteProviderConfig>> = {};
        if (savedRemoteMapJson) {
          try {
            parsedMap = JSON.parse(savedRemoteMapJson) as Partial<
              Record<RemoteProviderId, RemoteProviderConfig>
            >;
          } catch {
            parsedMap = {};
          }
        }
        const hydrated = await hydrateAndMigrateRemoteSecrets(parsedActiveRemote, parsedMap);
        if (!mounted) return;
        if (hydrated.activeConfig) {
          setRemoteConfig(hydrated.activeConfig);
        }
        setRemoteConfigsByProvider(hydrated.configsMap);
        if (hydrated.migratedLegacySecrets) {
          if (hydrated.activeConfig) {
            await setSetting(
              REMOTE_CONFIG_KEY,
              JSON.stringify(stripApiKeyFromConfig(hydrated.activeConfig))
            );
          }
          await setSetting(
            REMOTE_CONFIGS_MAP_KEY,
            JSON.stringify(stripApiKeysFromMap(hydrated.configsMap))
          );
        }

        setCustomModels(savedCustoms);
        setDownloadedModels(downloaded);
        setWorkspaces(wsList);
        setActiveWorkspaceId(initialWsId);
        setDocuments(docs);
        setMemories(mems);
        setPromptHistory(pHist);
        setPromptVariables(pVars);
        setSlashPresets(sPresets);
        setConversations(convs);
        setActiveConversationId(null);

        // Render UI immediately without blocking on GGUF weight loading
        setIsReady(true);

        if (savedModelId && downloaded.has(savedModelId)) {
          const spec = combinedCatalog.find((m) => m.id === savedModelId);
          const info = downloaded.get(savedModelId);
          if (spec && spec.role !== 'embedding' && info) {
            // Let DomWebView mount on Fabric before pushing loading state props
            await new Promise((r) => setTimeout(r, 1500));
            if (!mounted) return;
            setLoadingModelId(spec.id);
            try {
              await llmService.loadModel(
                spec,
                info.uri,
                Device.totalMemory ?? null,
                (p) => {
                  if (mounted) setModelLoadProgress(p);
                },
                info.mmprojUri ?? null
              );
              if (mounted) {
                setLoadedModelId(spec.id);
                setLocalVisionReady(llmService.isVisionLoaded());
              }
            } catch {
              // Ignore auto-load errors; user can load manually from Model Hub.
            } finally {
              if (mounted) {
                setLoadingModelId(null);
                setModelLoadProgress(0);
              }
            }
          }
        }
      } finally {
        if (mounted) setIsReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const runManagedDownload = useCallback(
    async (model: LocalModelSpec, isResume: boolean) => {
      setDownloads((prev) => ({
        ...prev,
        [model.id]: {
          progress: prev[model.id]?.progress ?? 0,
          bytesWritten: prev[model.id]?.bytesWritten ?? 0,
          totalBytes: prev[model.id]?.totalBytes ?? model.sizeBytes,
          isPaused: false,
        },
      }));

      let pausedCleanly = false;
      let lastTickAt = 0;
      const emitProgress = (progress: number, bytesWritten: number, totalBytes: number) => {
        const now = Date.now();
        if (progress < 1 && now - lastTickAt < 250) return;
        lastTickAt = now;
        setDownloads((prev) => ({
          ...prev,
          [model.id]: { progress, bytesWritten, totalBytes, isPaused: false },
        }));
      };

      try {
        const result = isResume
          ? await resumeModelDownload(model, emitProgress)
          : await downloadModel(model, emitProgress);

        if (!result) {
          pausedCleanly = true;
          setDownloads((prev) => {
            const cur = prev[model.id];
            if (!cur) return prev;
            return { ...prev, [model.id]: { ...cur, isPaused: true } };
          });
          return;
        }

        setDownloadedModels(listDownloadedModels([...customModels, ...MODEL_CATALOG]));
      } finally {
        if (!pausedCleanly) {
          setDownloads((prev) => {
            if (prev[model.id]?.isPaused) return prev;
            const next = { ...prev };
            delete next[model.id];
            return next;
          });
        }
      }
    },
    [customModels]
  );

  const startModelDownload = useCallback(
    async (model: LocalModelSpec) => {
      await runManagedDownload(model, false);
    },
    [runManagedDownload]
  );

  const pauseDownload = useCallback(async (modelId: string) => {
    const paused = await pauseModelDownload(modelId);
    if (paused) {
      setDownloads((prev) => {
        const cur = prev[modelId];
        if (!cur) return prev;
        return { ...prev, [modelId]: { ...cur, isPaused: true } };
      });
    }
  }, []);

  const resumeDownload = useCallback(
    async (model: LocalModelSpec) => {
      await runManagedDownload(model, true);
    },
    [runManagedDownload]
  );

  const cancelDownload = useCallback((modelId: string) => {
    cancelModelDownload(modelId);
    setDownloads((prev) => {
      const next = { ...prev };
      delete next[modelId];
      return next;
    });
  }, []);

  const removeModel = useCallback(
    async (model: LocalModelSpec) => {
      if (loadedModelId === model.id) {
        await llmService.unloadModel();
        setLoadedModelId(null);
      }
      if (model.id === EMBEDDER_MODEL_ID) {
        await embeddingService.release();
      }
      deleteDownloadedModel(model);
      let nextCustoms = customModels;
      if (model.isCustom) {
        await deleteCustomModelRecord(model.id);
        nextCustoms = customModels.filter((m) => m.id !== model.id);
        setCustomModels(nextCustoms);
      }
      setDownloadedModels(listDownloadedModels([...nextCustoms, ...MODEL_CATALOG]));
    },
    [customModels, loadedModelId]
  );

  const importCustomModel = useCallback(
    async (url: string, name?: string) => {
      const spec = parseCustomGgufUrl(url, name);
      await saveCustomModel(spec);
      const nextCustoms = [spec, ...customModels];
      setCustomModels(nextCustoms);
      return spec;
    },
    [customModels]
  );

  const activateModel = useCallback(
    async (model: LocalModelSpec) => {
      if (model.role === 'embedding') {
        throw new Error('Embedding models are loaded automatically for Document RAG.');
      }
      const current = listDownloadedModels([...customModels, ...MODEL_CATALOG]);
      const info = current.get(model.id);
      if (!info) {
        throw new Error('Download the model before loading it into memory.');
      }

      setLoadingModelId(model.id);
      setModelLoadProgress(0);
      try {
        await llmService.loadModel(
          model,
          info.uri,
          Device.totalMemory ?? null,
          setModelLoadProgress,
          info.mmprojUri ?? null
        );
        setLoadedModelId(model.id);
        setLocalVisionReady(llmService.isVisionLoaded());
        await setSetting(ACTIVE_MODEL_SETTING_KEY, model.id);
      } finally {
        setLoadingModelId(null);
        setModelLoadProgress(0);
      }
    },
    [customModels]
  );

  const unloadActiveModel = useCallback(async () => {
    await llmService.unloadModel();
    setLoadedModelId(null);
    setLocalVisionReady(false);
  }, []);

  const selectConversation = useCallback((id: string | null) => {
    setActiveConversationId(id);
  }, []);

  const startNewConversation = useCallback(async () => {
    const conv = await createConversation('New Chat', loadedModelId, activeWorkspaceId);
    setConversations((prev) => [conv, ...prev]);
    setActiveConversationId(conv.id);
    return conv;
  }, [activeWorkspaceId, loadedModelId]);

  const clearActiveConversation = useCallback(async () => {
    if (!activeConversationId) return;
    await clearConversationMessages(activeConversationId);
  }, [activeConversationId]);

  const removeConversation = useCallback(
    async (id: string) => {
      await dbDeleteConversation(id);
      const nextList = await listConversations(activeWorkspaceId);
      setConversations(nextList);
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    },
    [activeConversationId, activeWorkspaceId]
  );

  const renameConversation = useCallback(async (id: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    await updateConversationTitle(id, clean);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: clean, updated_at: Date.now() } : c))
    );
  }, []);

  const forkConversation = useCallback(
    async (messageId: string) => {
      if (!activeConversationId) return null;
      const forked = await forkConversationFromMessage(activeConversationId, messageId);
      setConversations((prev) => [forked, ...prev]);
      setActiveConversationId(forked.id);
      return forked;
    },
    [activeConversationId]
  );

  const selectWorkspace = useCallback(
    async (workspaceId: string) => {
      setActiveWorkspaceId(workspaceId);
      const [docs, mems, convs, pHist] = await Promise.all([
        listWorkspaceDocuments(workspaceId),
        listMemories(workspaceId),
        listConversations(workspaceId),
        listPromptHistory(workspaceId),
      ]);
      setDocuments(docs);
      setMemories(mems);
      setPromptHistory(pHist);
      setConversations(convs);
      setActiveConversationId(null);
    },
    []
  );

  const createNewWorkspace = useCallback(
    async (name: string, systemPrompt?: string) => {
      const ws = await createWorkspace(name, systemPrompt);
      setWorkspaces((prev) => [...prev, ws]);
      await selectWorkspace(ws.id);
      return ws;
    },
    [selectWorkspace]
  );

  const renameWorkspace = useCallback(async (id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    await dbRenameWorkspace(id, clean);
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === id ? { ...w, name: clean, updated_at: Date.now() } : w))
    );
  }, []);

  const deleteWorkspace = useCallback(
    async (id: string) => {
      await dbDeleteWorkspace(id);
      const remaining = workspaces.filter((w) => w.id !== id);
      setWorkspaces(remaining);
      if (activeWorkspaceId === id && remaining[0]) {
        await selectWorkspace(remaining[0].id);
      }
    },
    [activeWorkspaceId, selectWorkspace, workspaces]
  );

  const updateWorkspacePrompt = useCallback(
    async (id: string, systemPrompt: string) => {
      await updateWorkspaceSystemPrompt(id, systemPrompt);
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, system_prompt: systemPrompt } : w))
      );
      if (id === activeWorkspaceId) {
        setPromptHistory(await listPromptHistory(id));
      }
    },
    [activeWorkspaceId]
  );

  const updateWorkspaceSettings = useCallback(
    async (
      id: string,
      systemPrompt: string,
      temperature: number,
      ragTopK: number,
      extra?: WorkspaceSettingsPatch
    ) => {
      const clampedTemp = Math.min(1.5, Math.max(0, Number(temperature.toFixed(2))));
      const clampedTopK = Math.min(8, Math.max(1, Math.round(ragTopK)));
      const clampedThreshold =
        extra?.similarityThreshold !== undefined
          ? Math.min(0.8, Math.max(0.05, Number(extra.similarityThreshold.toFixed(2))))
          : undefined;
      const clampedWindow =
        extra?.historyWindow !== undefined
          ? Math.min(24, Math.max(4, Math.round(extra.historyWindow)))
          : undefined;

      await dbUpdateWorkspaceSettings(id, systemPrompt, clampedTemp, clampedTopK, extra);
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === id
            ? {
                ...w,
                system_prompt: systemPrompt,
                temperature: clampedTemp,
                rag_top_k: clampedTopK,
                chat_mode: extra?.chatMode ?? w.chat_mode ?? 'chat',
                similarity_threshold: clampedThreshold ?? w.similarity_threshold ?? 0.15,
                history_window: clampedWindow ?? w.history_window ?? 12,
                query_refusal_response:
                  extra?.queryRefusalResponse !== undefined
                    ? extra.queryRefusalResponse
                    : w.query_refusal_response,
                suggested_prompts_json:
                  extra?.suggestedPromptsJson !== undefined
                    ? extra.suggestedPromptsJson
                    : w.suggested_prompts_json,
                provider_override_json:
                  extra?.providerOverrideJson !== undefined
                    ? extra.providerOverrideJson
                    : w.provider_override_json,
              }
            : w
        )
      );
      if (id === activeWorkspaceId) {
        setPromptHistory(await listPromptHistory(id));
      }
    },
    [activeWorkspaceId]
  );

  const deletePromptHistoryItem = useCallback(async (id: string) => {
    await dbDeletePromptHistoryItem(id);
    setPromptHistory((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const savePromptVariable = useCallback(async (key: string, value: string) => {
    const saved = await dbUpsertPromptVariable(key, value);
    setPromptVariables((prev) => {
      const filtered = prev.filter((v) => v.key !== saved.key);
      return [...filtered, saved].sort((a, b) => a.key.localeCompare(b.key));
    });
  }, []);

  const deletePromptVariable = useCallback(async (key: string) => {
    await dbDeletePromptVariable(key);
    setPromptVariables((prev) => prev.filter((v) => v.key !== key));
  }, []);

  const saveSlashPreset = useCallback(
    async (input: { id?: string; command: string; prompt: string; description?: string }) => {
      const saved = await dbUpsertSlashPreset(input);
      setSlashPresets((prev) => {
        const filtered = prev.filter((p) => p.id !== saved.id && p.command !== saved.command);
        return [...filtered, saved].sort((a, b) => a.command.localeCompare(b.command));
      });
      return saved;
    },
    []
  );

  const deleteSlashPreset = useCallback(async (id: string) => {
    await dbDeleteSlashPreset(id);
    setSlashPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const indexParsedDocument = useCallback(
    async (parsed: ParsedLocalDocument, sourceType: DocumentSourceType): Promise<DocumentRecord> => {
      setIsIndexingDocument(true);
      try {
        const chunks = splitTextIntoChunks(parsed.text, {
          chunkSize: 700,
          chunkOverlap: 100,
          sourceName: parsed.filename,
        });

        const embedderUri = downloadedModels.get(EMBEDDER_MODEL_ID)?.uri ?? null;
        let usedDense = false;
        const indexedChunks: { chunkIndex: number; content: string; embeddingJson: string | null }[] =
          [];

        for (const ch of chunks) {
          let vec: number[] | null = null;
          if (embedderUri) {
            try {
              vec = await embeddingService.embedText(ch.rawText, embedderUri);
              if (vec && vec.length > 0) usedDense = true;
            } catch {
              vec = null;
            }
          }
          indexedChunks.push({
            chunkIndex: ch.index,
            content: ch.content,
            embeddingJson: serializeEmbedding(vec),
          });
        }

        const saved = await saveIndexedDocument(
          activeWorkspaceId,
          parsed.filename,
          parsed.mimeType,
          parsed.sizeBytes,
          usedDense ? 'dense' : 'lexical',
          indexedChunks,
          sourceType
        );
        setDocuments((prev) => [saved, ...prev]);
        return saved;
      } finally {
        setIsIndexingDocument(false);
      }
    },
    [activeWorkspaceId, downloadedModels]
  );

  const attachDocumentToWorkspace = useCallback(async () => {
    const parsed = await pickAndParseLocalDocument();
    if (!parsed) return null;
    return indexParsedDocument(parsed, 'file');
  }, [indexParsedDocument]);

  const attachWebUrlToWorkspace = useCallback(
    async (url: string) => {
      const parsed = await fetchAndParseWebUrl(url);
      return indexParsedDocument(parsed, 'url');
    },
    [indexParsedDocument]
  );

  const attachNoteToWorkspace = useCallback(
    async (title: string, content: string) => {
      const parsed = parseRawNoteDocument(title, content);
      return indexParsedDocument(parsed, 'note');
    },
    [indexParsedDocument]
  );

  const toggleDocumentPin = useCallback(async (documentId: string, pinned: boolean) => {
    await toggleDocumentPinned(documentId, pinned);
    setDocuments((prev) =>
      prev.map((d) => (d.id === documentId ? { ...d, is_pinned: pinned ? 1 : 0 } : d))
    );
  }, []);

  const getDocumentChunks = useCallback(async (documentId: string) => {
    return listDocumentChunks(documentId);
  }, []);

  const removeDocumentFromWorkspace = useCallback(async (documentId: string) => {
    await deleteDocumentRecord(documentId);
    setDocuments((prev) => prev.filter((d) => d.id !== documentId));
  }, []);

  const addMemory = useCallback(
    async (content: string, scope: MemoryScope = 'workspace') => {
      const created = await addMemoryRecord(
        content,
        scope,
        scope === 'global' ? null : activeWorkspaceId
      );
      setMemories((prev) => [created, ...prev]);
      return created;
    },
    [activeWorkspaceId]
  );

  const updateMemory = useCallback(async (memoryId: string, content: string) => {
    const clean = content.trim();
    if (!clean) return;
    await dbUpdateMemoryRecord(memoryId, clean);
    setMemories((prev) => prev.map((m) => (m.id === memoryId ? { ...m, content: clean } : m)));
  }, []);

  const toggleMemoryScope = useCallback(
    async (memoryId: string, nextScope: MemoryScope) => {
      await dbToggleMemoryScope(memoryId, nextScope, activeWorkspaceId);
      setMemories((prev) =>
        prev.map((m) =>
          m.id === memoryId
            ? { ...m, scope: nextScope, workspace_id: nextScope === 'global' ? null : activeWorkspaceId }
            : m
        )
      );
    },
    [activeWorkspaceId]
  );

  const deleteMemory = useCallback(async (memoryId: string) => {
    await deleteMemoryRecord(memoryId);
    setMemories((prev) => prev.filter((m) => m.id !== memoryId));
  }, []);

  const setExecutionMode = useCallback(async (mode: ExecutionMode) => {
    setExecutionModeState(mode);
    await setSetting(EXECUTION_MODE_KEY, mode);
  }, []);

  const saveRemoteConfig = useCallback(async (config: RemoteProviderConfig) => {
    const pid: RemoteProviderId = config.providerId ?? 'ollama';
    const entry: RemoteProviderConfig = { ...config, providerId: pid };
    await setProviderApiKey(pid, entry.apiKey ?? '');
    setRemoteConfig(entry);
    setRemoteConfigsByProvider((prev) => {
      const next = { ...prev, [pid]: entry };
      void setSetting(REMOTE_CONFIGS_MAP_KEY, JSON.stringify(stripApiKeysFromMap(next)));
      return next;
    });
    await setSetting(REMOTE_CONFIG_KEY, JSON.stringify(stripApiKeyFromConfig(entry)));
  }, []);

  const hasActiveDownloads = Object.values(downloads).some((d) => !d.isPaused);
  useEffect(() => {
    const tag = 'infinity-background-io';
    if (isIndexingDocument || hasActiveDownloads) {
      void activateKeepAwakeAsync(tag).catch(() => {});
    } else {
      void deactivateKeepAwake(tag).catch(() => {});
    }
    return () => {
      void deactivateKeepAwake(tag).catch(() => {});
    };
  }, [hasActiveDownloads, isIndexingDocument]);

  const fetchRemoteModels = useCallback(
    async (baseUrl: string, apiKey?: string, providerId?: RemoteProviderId) => {
      const models = await remoteProvider.fetchModels(baseUrl, apiKey, providerId);
      setRemoteModels(models);
      return models;
    },
    []
  );

  const completeOnboarding = useCallback(async () => {
    setOnboardingComplete(true);
    await setSetting(ONBOARDING_COMPLETE_KEY, '1');
  }, []);

  const reopenOnboarding = useCallback(async () => {
    setOnboardingComplete(false);
    await setSetting(ONBOARDING_COMPLETE_KEY, '0');
  }, []);

  const setReasoningEffort = useCallback(async (effort: ReasoningEffort) => {
    setReasoningEffortState(effort);
    await setSetting(REASONING_EFFORT_KEY, effort);
  }, []);

  const setAutoRoutingEnabled = useCallback(async (enabled: boolean) => {
    setAutoRoutingEnabledState(enabled);
    await setSetting(AUTO_ROUTING_KEY, enabled ? '1' : '0');
  }, []);

  const setBiometricLockEnabled = useCallback(async (enabled: boolean) => {
    setBiometricLockEnabledState(enabled);
    await setSetting(BIOMETRIC_LOCK_KEY, enabled ? '1' : '0');
  }, []);

  const wipeAllData = useCallback(async () => {
    await Promise.all([wipeAllWorkspaceData(), clearAllProviderApiKeys()]);
    const wsList = await listWorkspaces();
    const fallbackWsId = wsList[0]?.id ?? DEFAULT_WORKSPACE_ID;
    setWorkspaces(wsList);
    setActiveWorkspaceId(fallbackWsId);
    setDocuments([]);
    setMemories([]);
    setPromptHistory([]);
    setPromptVariables([]);
    setConversations([]);
    setActiveConversationId(null);
    setRemoteConfig(DEFAULT_REMOTE_CONFIG);
    setRemoteConfigsByProvider({});
    setRemoteModels([]);
    setExecutionModeState('local');
    setBiometricLockEnabledState(false);
  }, []);

  const retrieveRagForQuery = useCallback(
    async (
      query: string,
      recentHistory?: { role: string; content: string }[],
      maxContextChars = 4800
    ) => {
      if (!ragEnabled || documents.length === 0) {
        return { systemContext: '', citations: [], queryModeNoMatch: false };
      }

      const ws = workspaces.find((w) => w.id === activeWorkspaceId);
      const topK = ws?.rag_top_k ?? 4;
      const chatMode = ws?.chat_mode ?? 'chat';
      const minScore = ws?.similarity_threshold ?? 0.15;
      const chunks = await listWorkspaceChunks(activeWorkspaceId);
      if (chunks.length === 0) {
        return { systemContext: '', citations: [], queryModeNoMatch: false };
      }

      const embedderUri = downloadedModels.get(EMBEDDER_MODEL_ID)?.uri ?? null;
      let queryVec: number[] | null = null;
      if (embedderUri && chunks.some((c) => Boolean(c.embedding_json))) {
        try {
          queryVec = await embeddingService.embedText(query, embedderUri);
        } catch {
          queryVec = null;
        }
      }

      const pinnedDocIds = new Set(
        documents.filter((d) => d.is_pinned === 1).map((d) => d.id)
      );
      const historyHints = extractHistoryCitationHints(recentHistory ?? []);

      const citations = retrieveTopChunks(query, chunks, queryVec, topK, minScore, {
        pinnedDocIds,
        historyHints,
      });
      if (chatMode === 'query' && citations.length === 0) {
        return { systemContext: '', citations: [], queryModeNoMatch: true };
      }

      const systemContext = buildRagSystemContext(chunks, citations, chatMode, maxContextChars);
      return { systemContext, citations, queryModeNoMatch: false };
    },
    [activeWorkspaceId, documents, downloadedModels, ragEnabled, workspaces]
  );

  return (
    <AppContext.Provider
      value={{
        isReady,
        onboardingComplete,
        executionMode,
        remoteConfig,
        remoteConfigsByProvider,
        remoteModels,
        allModels,
        downloadedModels,
        downloads,
        loadedModelId,
        loadingModelId,
        modelLoadProgress,
        localVisionReady,
        reasoningEffort,
        autoRoutingEnabled,
        biometricLockEnabled,
        workspaces,
        activeWorkspaceId,
        documents,
        memories,
        promptHistory,
        promptVariables,
        slashPresets,
        isIndexingDocument,
        ragEnabled,
        conversations,
        activeConversationId,
        refreshModels,
        startModelDownload,
        pauseDownload,
        resumeDownload,
        cancelDownload,
        removeModel,
        importCustomModel,
        activateModel,
        unloadActiveModel,
        selectConversation,
        startNewConversation,
        clearActiveConversation,
        removeConversation,
        renameConversation,
        forkConversation,
        refreshConversations,
        selectWorkspace,
        createNewWorkspace,
        renameWorkspace,
        deleteWorkspace,
        updateWorkspacePrompt,
        updateWorkspaceSettings,
        deletePromptHistoryItem,
        savePromptVariable,
        deletePromptVariable,
        saveSlashPreset,
        deleteSlashPreset,
        attachDocumentToWorkspace,
        attachWebUrlToWorkspace,
        attachNoteToWorkspace,
        toggleDocumentPin,
        getDocumentChunks,
        removeDocumentFromWorkspace,
        addMemory,
        updateMemory,
        toggleMemoryScope,
        deleteMemory,
        setExecutionMode,
        saveRemoteConfig,
        fetchRemoteModels,
        completeOnboarding,
        reopenOnboarding,
        setRagEnabled,
        setReasoningEffort,
        setAutoRoutingEnabled,
        setBiometricLockEnabled,
        wipeAllData,
        retrieveRagForQuery,
      }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
