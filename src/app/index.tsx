import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Device from 'expo-device';
import type { RNLlamaOAICompatibleMessage } from 'llama.rn';

import { useAppContext } from '@/context/AppContext';
import {
  addMessage,
  DEFAULT_SYSTEM_PROMPT,
  deleteMessageRecord,
  deleteMessagesAfter,
  listMessages,
  MessageRecord,
  updateConversationTitle,
  updateMessageContent,
  type WorkspaceSettingsPatch,
} from '@/db/database';
import InfinityApp from '@/dom/InfinityApp';
import type { DomModelItem, ShellScreen } from '@/dom/bridge/types';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { computeInferenceProfile, evaluateModelFit } from '@/services/deviceProfile';
import { exportConversationFile, type ExportFormat } from '@/services/exportService';
import { HapticsService } from '@/services/haptics';
import { type ChatImageAttachment, pickImageAttachment } from '@/services/imageAttachment';
import { llmService } from '@/services/llmService';
import { formatMemoriesForPrompt, type MemoryScope } from '@/services/memoryService';
import { getAvailableDiskSpaceBytes } from '@/services/modelManager';
import {
  type ExecutionMode,
  getProviderPreset,
  type RemoteChatMessage,
  remoteProvider,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import { parseThinkBlocks } from '@/services/streamParser';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class DomErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected UI error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorFallback}>
          <Text style={styles.errorTitle}>Infinity LLM recovered from an error</Text>
          <Text style={styles.errorMessage}>{this.state.message}</Text>
          <Pressable
            onPress={() => this.setState({ hasError: false, message: '' })}
            style={styles.retryButton}>
            <Text style={styles.retryLabel}>Reload UI</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootAppScreen() {
  const reducedMotion = useReducedMotion();
  const {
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
    workspaces,
    activeWorkspaceId,
    documents,
    memories,
    isIndexingDocument,
    ragEnabled,
    conversations,
    activeConversationId,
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
    refreshConversations,
    selectWorkspace,
    createNewWorkspace,
    updateWorkspacePrompt,
    updateWorkspaceSettings,
    attachDocumentToWorkspace,
    attachWebUrlToWorkspace,
    attachNoteToWorkspace,
    toggleDocumentPin,
    getDocumentChunks,
    removeDocumentFromWorkspace,
    addMemory,
    deleteMemory,
    setExecutionMode,
    saveRemoteConfig,
    fetchRemoteModels,
    completeOnboarding,
    reopenOnboarding,
    setRagEnabled,
    retrieveRagForQuery,
  } = useAppContext();

  const [activeScreen, setActiveScreen] = useState<ShellScreen>('home');
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const [pendingImage, setPendingImage] = useState<ChatImageAttachment | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const lastFlushRef = useRef(0);
  const totalRamBytes = Device.totalMemory ?? null;

  const loadMessages = useCallback(async () => {
    if (!activeConversationId) return;
    const rows = await listMessages(activeConversationId);
    setMessages(rows);
  }, [activeConversationId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const domModels: DomModelItem[] = useMemo(
    () =>
      allModels.map((spec) => {
        const downloaded = downloadedModels.get(spec.id);
        const fit = evaluateModelFit(spec.ramRequiredGb, totalRamBytes);
        return {
          ...spec,
          isDownloaded: Boolean(downloaded),
          downloadedSizeBytes: downloaded?.sizeBytes,
          isLoaded: loadedModelId === spec.id,
          isLoading: loadingModelId === spec.id,
          loadProgress: loadingModelId === spec.id ? modelLoadProgress : 0,
          fitStatus: fit.status,
          fitReason: fit.reason,
          downloadState: downloads[spec.id],
        };
      }),
    [allModels, downloadedModels, downloads, loadedModelId, loadingModelId, modelLoadProgress, totalRamBytes]
  );

  const deviceStats = useMemo(() => {
    const profile = computeInferenceProfile(totalRamBytes);
    return {
      totalRamBytes,
      availableDiskBytes: getAvailableDiskSpaceBytes(),
      inferenceTier: profile.tierLabel,
      platform: Platform.OS,
      reducedMotion,
    };
  }, [reducedMotion, totalRamBytes, downloadedModels]);

  const handleNavigate = useCallback(async (screen: ShellScreen) => {
    setActiveScreen(screen);
  }, []);

  const validateActiveEngine = useCallback((): {
    isRemote: boolean;
    activeModelTag: string;
  } | null => {
    const isRemote = executionMode === 'remote';
    if (!isRemote && !loadedModelId) {
      Alert.alert(
        'No Model Loaded',
        'Download and load an on-device GGUF model, or select a cloud/LAN provider in Providers.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Providers', onPress: () => setActiveScreen('models') },
        ]
      );
      return null;
    }
    if (isRemote) {
      const preset = getProviderPreset(remoteConfig.providerId ?? 'ollama');
      const missingUrl = !remoteConfig.baseUrl.trim();
      const missingModel = !remoteConfig.modelName.trim();
      const missingKey = preset.requiresApiKey && !remoteConfig.apiKey?.trim();
      if (missingUrl || missingModel || missingKey) {
        Alert.alert(
          `${preset.shortName} Setup Incomplete`,
          `Configure your ${preset.shortName} ${missingKey ? 'API key and ' : ''}model in Providers first.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Providers', onPress: () => setActiveScreen('models') },
          ]
        );
        return null;
      }
    }
    return {
      isRemote,
      activeModelTag: isRemote
        ? `${remoteConfig.providerId ?? 'remote'}:${remoteConfig.modelName}`
        : loadedModelId!,
    };
  }, [executionMode, loadedModelId, remoteConfig]);

  const executeCompletion = useCallback(
    async (
      convId: string,
      history: MessageRecord[],
      queryText: string,
      isRemote: boolean,
      activeModelTag: string
    ) => {
      setChatError(null);
      setIsGenerating(true);
      setStreamingText('');
      setStreamingThinking('');
      lastFlushRef.current = 0;

      const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
      const baseSystem = activeWorkspace?.system_prompt || DEFAULT_SYSTEM_PROMPT;
      const temperature = activeWorkspace?.temperature ?? 0.7;
      const historyWindow = activeWorkspace?.history_window ?? 12;
      const memoriesBlock = formatMemoriesForPrompt(memories);
      const rag = await retrieveRagForQuery(queryText);

      if (rag.queryModeNoMatch) {
        const refusalMsg = await addMessage(
          convId,
          'assistant',
          `No matching excerpts found in your pinned workspace documents (min similarity ${(activeWorkspace?.similarity_threshold ?? 0.15).toFixed(2)}). Lower the similarity threshold or switch workspace mode to **Chat** to allow general knowledge.`,
          activeModelTag,
          null,
          undefined,
          0
        );
        setMessages((prev) => [...prev, refusalMsg]);
        setIsGenerating(false);
        HapticsService.tick();
        return;
      }

      const combinedSystem = [baseSystem, memoriesBlock, rag.systemContext]
        .filter(Boolean)
        .join('\n\n');

      const windowSlice = history.slice(-historyWindow);
      const localPromptMessages: RNLlamaOAICompatibleMessage[] = [
        { role: 'system', content: combinedSystem },
        ...windowSlice.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ];
      const remotePromptMessages: RemoteChatMessage[] = [
        { role: 'system', content: combinedSystem },
        ...windowSlice.map((m): RemoteChatMessage => {
          if (m.image_data_url && m.role === 'user') {
            return {
              role: 'user',
              content: [
                { type: 'text', text: m.content || 'Describe this image.' },
                { type: 'image_url', image_url: { url: m.image_data_url } },
              ],
            };
          }
          return { role: m.role, content: m.content };
        }),
      ];

      const startedAt = Date.now();
      try {
        const onToken = (accumulated: string) => {
          const now = Date.now();
          if (now - lastFlushRef.current < 40) return;
          lastFlushRef.current = now;
          const parsed = parseThinkBlocks(accumulated);
          setStreamingThinking(parsed.thinking);
          setStreamingText(parsed.content || accumulated);
        };

        const result = isRemote
          ? await remoteProvider.streamReply(remoteConfig, remotePromptMessages, onToken, temperature)
          : await llmService.generateReply(localPromptMessages, onToken, temperature);

        const durationMs = Date.now() - startedAt;
        const assistantMsg = await addMessage(
          convId,
          'assistant',
          result.text || '(Empty response)',
          activeModelTag,
          result.tokensPerSecond,
          rag.citations,
          durationMs
        );
        setMessages((prev) => [...prev, assistantMsg]);
        HapticsService.tick();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to generate reply.';
        setChatError(message);
      } finally {
        setStreamingText('');
        setStreamingThinking('');
        setIsGenerating(false);
      }
    },
    [activeWorkspaceId, memories, remoteConfig, retrieveRagForQuery, workspaces]
  );

  const handlePickImage = useCallback(async () => {
    try {
      const picked = await pickImageAttachment();
      if (picked) {
        setPendingImage(picked);
        HapticsService.stamp();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to attach image.';
      Alert.alert('Image Error', message);
    }
  }, []);

  const handleClearPendingImage = useCallback(async () => {
    setPendingImage(null);
  }, []);

  const handleSendMessage = useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      const attachedImage = pendingImage;
      if ((!trimmed && !attachedImage) || isGenerating) return;

      const engine = validateActiveEngine();
      if (!engine) return;

      if (attachedImage && !engine.isRemote) {
        Alert.alert(
          'Vision Provider Required',
          'On-device text GGUF models do not support images yet. Switch to a Vision cloud/LAN provider (OpenAI, Gemini, Claude, OpenRouter, or Ollama LLaVA) in Providers, or remove the image.',
          [
            { text: 'Open Providers', onPress: () => setActiveScreen('models') },
            { text: 'OK', style: 'cancel' },
          ]
        );
        return;
      }

      const effectiveText = trimmed || 'Analyze this image.';
      const convId = activeConversationId ?? (await startNewConversation()).id;
      const userMsg = await addMessage(
        convId,
        'user',
        effectiveText,
        engine.activeModelTag,
        null,
        undefined,
        null,
        attachedImage?.dataUrl ?? null
      );
      setPendingImage(null);
      const updatedHistory = [...messages, userMsg];
      setMessages(updatedHistory);

      if (messages.length === 0) {
        const autoTitle =
          effectiveText.length > 36 ? `${effectiveText.slice(0, 36)}...` : effectiveText;
        await updateConversationTitle(convId, autoTitle);
        await refreshConversations();
      }

      await executeCompletion(
        convId,
        updatedHistory,
        effectiveText,
        engine.isRemote,
        engine.activeModelTag
      );
    },
    [
      activeConversationId,
      executeCompletion,
      isGenerating,
      messages,
      pendingImage,
      refreshConversations,
      startNewConversation,
      validateActiveEngine,
    ]
  );

  const handleRegenerateLast = useCallback(async () => {
    if (isGenerating || !activeConversationId || messages.length === 0) return;
    const engine = validateActiveEngine();
    if (!engine) return;

    let nextHistory = [...messages];
    const last = nextHistory[nextHistory.length - 1];
    if (last?.role === 'assistant') {
      await deleteMessageRecord(last.id);
      nextHistory = nextHistory.slice(0, -1);
      setMessages(nextHistory);
    }

    const lastUser = [...nextHistory].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    await executeCompletion(
      activeConversationId,
      nextHistory,
      lastUser.content,
      engine.isRemote,
      engine.activeModelTag
    );
  }, [activeConversationId, executeCompletion, isGenerating, messages, validateActiveEngine]);

  const handleEditMessageAndResend = useCallback(
    async (messageId: string, newContent: string) => {
      const trimmed = newContent.trim();
      if (!trimmed || isGenerating || !activeConversationId) return;
      const engine = validateActiveEngine();
      if (!engine) return;

      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const target = messages[idx];
      await updateMessageContent(messageId, trimmed);
      await deleteMessagesAfter(activeConversationId, target.created_at);

      const truncatedHistory = messages
        .slice(0, idx + 1)
        .map((m) => (m.id === messageId ? { ...m, content: trimmed } : m));
      setMessages(truncatedHistory);

      await executeCompletion(
        activeConversationId,
        truncatedHistory,
        trimmed,
        engine.isRemote,
        engine.activeModelTag
      );
    },
    [activeConversationId, executeCompletion, isGenerating, messages, validateActiveEngine]
  );

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      if (isGenerating) return;
      await deleteMessageRecord(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      HapticsService.tick();
    },
    [isGenerating]
  );

  const handleDismissError = useCallback(async () => {
    setChatError(null);
  }, []);

  const handleStopGeneration = useCallback(async () => {
    remoteProvider.abort();
    await llmService.stopGeneration();
  }, []);

  const handleSelectConversation = useCallback(
    async (id: string) => {
      selectConversation(id);
    },
    [selectConversation]
  );

  const handleNewConversation = useCallback(async () => {
    await startNewConversation();
  }, [startNewConversation]);

  const handleClearConversation = useCallback(async () => {
    await clearActiveConversation();
    setMessages([]);
    HapticsService.tick();
  }, [clearActiveConversation]);

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      await removeConversation(id);
    },
    [removeConversation]
  );

  const handleRenameConversation = useCallback(
    async (id: string, title: string) => {
      await renameConversation(id, title);
    },
    [renameConversation]
  );

  const handleExportConversation = useCallback(
    async (format: ExportFormat = 'md') => {
      if (messages.length === 0) {
        Alert.alert('Nothing to Export', 'Send at least one message in this thread first.');
        return;
      }
      const conv = conversations.find((c) => c.id === activeConversationId) ?? null;
      const ws = workspaces.find((w) => w.id === activeWorkspaceId);
      try {
        await exportConversationFile(conv, messages, ws?.name ?? 'Personal', format);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Export failed.';
        Alert.alert('Export Error', message);
      }
    },
    [activeConversationId, activeWorkspaceId, conversations, messages, workspaces]
  );

  const handleSelectWorkspace = useCallback(
    async (workspaceId: string) => {
      await selectWorkspace(workspaceId);
    },
    [selectWorkspace]
  );

  const handleCreateWorkspace = useCallback(
    async (name: string, systemPrompt?: string) => {
      await createNewWorkspace(name, systemPrompt);
      HapticsService.stamp();
    },
    [createNewWorkspace]
  );

  const handleUpdateWorkspacePrompt = useCallback(
    async (workspaceId: string, systemPrompt: string) => {
      await updateWorkspacePrompt(workspaceId, systemPrompt);
    },
    [updateWorkspacePrompt]
  );

  const handleUpdateWorkspaceSettings = useCallback(
    async (
      workspaceId: string,
      systemPrompt: string,
      temperature: number,
      ragTopK: number,
      extra?: WorkspaceSettingsPatch
    ) => {
      await updateWorkspaceSettings(workspaceId, systemPrompt, temperature, ragTopK, extra);
      HapticsService.stamp();
    },
    [updateWorkspaceSettings]
  );

  const handleAttachDocument = useCallback(async () => {
    try {
      const doc = await attachDocumentToWorkspace();
      if (doc) {
        HapticsService.stamp();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to index document.';
      Alert.alert('Document Indexing Error', message);
    }
  }, [attachDocumentToWorkspace]);

  const handleAttachWebUrl = useCallback(
    async (url: string) => {
      try {
        await attachWebUrlToWorkspace(url);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to fetch URL.';
        Alert.alert('Web URL Indexing Error', message);
        throw err;
      }
    },
    [attachWebUrlToWorkspace]
  );

  const handleAttachNote = useCallback(
    async (title: string, content: string) => {
      try {
        await attachNoteToWorkspace(title, content);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to index note.';
        Alert.alert('Note Indexing Error', message);
        throw err;
      }
    },
    [attachNoteToWorkspace]
  );

  const handleToggleDocumentPin = useCallback(
    async (documentId: string, pinned: boolean) => {
      await toggleDocumentPin(documentId, pinned);
      HapticsService.selection();
    },
    [toggleDocumentPin]
  );

  const handleGetDocumentChunks = useCallback(
    async (documentId: string) => {
      return getDocumentChunks(documentId);
    },
    [getDocumentChunks]
  );

  const handleDeleteDocument = useCallback(
    async (documentId: string) => {
      await removeDocumentFromWorkspace(documentId);
    },
    [removeDocumentFromWorkspace]
  );

  const handleToggleRag = useCallback(
    async (enabled: boolean) => {
      setRagEnabled(enabled);
    },
    [setRagEnabled]
  );

  const handleAddMemory = useCallback(
    async (content: string, scope: MemoryScope = 'workspace') => {
      if (!content.trim()) return;
      await addMemory(content, scope);
      HapticsService.stamp();
    },
    [addMemory]
  );

  const handleDeleteMemory = useCallback(
    async (memoryId: string) => {
      await deleteMemory(memoryId);
    },
    [deleteMemory]
  );

  const handleDownloadModel = useCallback(
    async (modelId: string) => {
      const spec = allModels.find((m) => m.id === modelId);
      if (!spec) return;
      try {
        await startModelDownload(spec);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Download failed.';
        if (!message.toLowerCase().includes('cancel')) {
          Alert.alert('Download Error', message);
        }
      }
    },
    [allModels, startModelDownload]
  );

  const handlePauseDownload = useCallback(
    async (modelId: string) => {
      try {
        await pauseDownload(modelId);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to pause download.';
        Alert.alert('Pause Error', message);
      }
    },
    [pauseDownload]
  );

  const handleResumeDownload = useCallback(
    async (modelId: string) => {
      const spec = allModels.find((m) => m.id === modelId);
      if (!spec) return;
      try {
        await resumeDownload(spec);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to resume download.';
        if (!message.toLowerCase().includes('cancel')) {
          Alert.alert('Resume Error', message);
        }
      }
    },
    [allModels, resumeDownload]
  );

  const handleCancelDownload = useCallback(
    async (modelId: string) => {
      cancelDownload(modelId);
    },
    [cancelDownload]
  );

  const handleLoadModel = useCallback(
    async (modelId: string) => {
      const spec = allModels.find((m) => m.id === modelId);
      if (!spec) return;
      try {
        await activateModel(spec);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load model.';
        Alert.alert('Model Load Error', message);
      }
    },
    [activateModel, allModels]
  );

  const handleUnloadModel = useCallback(async () => {
    await unloadActiveModel();
  }, [unloadActiveModel]);

  const handleDeleteModel = useCallback(
    async (modelId: string) => {
      const spec = allModels.find((m) => m.id === modelId);
      if (!spec) return;
      try {
        await removeModel(spec);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to delete model.';
        Alert.alert('Delete Error', message);
      }
    },
    [allModels, removeModel]
  );

  const handleImportCustomModel = useCallback(
    async (url: string, name?: string) => {
      try {
        await importCustomModel(url, name);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid GGUF URL.';
        Alert.alert('Import Error', message);
      }
    },
    [importCustomModel]
  );

  const handleSetExecutionMode = useCallback(
    async (mode: ExecutionMode) => {
      await setExecutionMode(mode);
      HapticsService.selection();
    },
    [setExecutionMode]
  );

  const handleSaveRemoteConfig = useCallback(
    async (config: RemoteProviderConfig) => {
      await saveRemoteConfig(config);
      HapticsService.stamp();
    },
    [saveRemoteConfig]
  );

  const handleFetchRemoteModels = useCallback(
    async (baseUrl: string, apiKey?: string, providerId?: RemoteProviderId) => {
      try {
        await fetchRemoteModels(baseUrl, apiKey, providerId);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to fetch models.';
        Alert.alert('Provider Connection Error', message);
      }
    },
    [fetchRemoteModels]
  );

  const handleCompleteOnboarding = useCallback(async () => {
    await completeOnboarding();
    setActiveScreen('home');
    HapticsService.stamp();
  }, [completeOnboarding]);

  const handleReopenOnboarding = useCallback(async () => {
    await reopenOnboarding();
    setActiveScreen('onboarding');
    HapticsService.tick();
  }, [reopenOnboarding]);

  const handleHaptic = useCallback(async (type: 'tick' | 'pulse' | 'stamp' | 'selection') => {
    await HapticsService.trigger(type);
  }, []);

  if (!isReady) {
    return <View style={styles.root} />;
  }

  const effectiveScreen: ShellScreen = !onboardingComplete ? 'onboarding' : activeScreen;

  return (
    <View style={styles.root}>
      <DomErrorBoundary>
        <InfinityApp
          dom={{
            style: styles.domContainer,
            scrollEnabled: false,
            allowsInlineMediaPlayback: true,
          }}
          isReady={isReady}
          onboardingComplete={onboardingComplete}
          activeScreen={effectiveScreen}
          executionMode={executionMode}
          remoteConfig={remoteConfig}
          remoteConfigsByProvider={remoteConfigsByProvider}
          remoteModels={remoteModels}
          activeModelId={loadedModelId}
          loadingModelId={loadingModelId}
          modelLoadProgress={modelLoadProgress}
          models={domModels}
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          documents={documents}
          memories={memories}
          isIndexingDocument={isIndexingDocument}
          ragEnabled={ragEnabled}
          conversations={conversations}
          activeConversationId={activeConversationId}
          messages={messages}
          isGenerating={isGenerating}
          streamingText={streamingText}
          streamingThinking={streamingThinking}
          pendingImage={
            pendingImage
              ? {
                  id: pendingImage.id,
                  filename: pendingImage.filename,
                  dataUrl: pendingImage.dataUrl,
                }
              : null
          }
          chatError={chatError}
          device={deviceStats}
          onNavigate={handleNavigate}
          onSendMessage={handleSendMessage}
          onPickImage={handlePickImage}
          onClearPendingImage={handleClearPendingImage}
          onEditMessageAndResend={handleEditMessageAndResend}
          onDeleteMessage={handleDeleteMessage}
          onRegenerateLast={handleRegenerateLast}
          onDismissError={handleDismissError}
          onStopGeneration={handleStopGeneration}
          onSelectConversation={handleSelectConversation}
          onNewConversation={handleNewConversation}
          onClearConversation={handleClearConversation}
          onDeleteConversation={handleDeleteConversation}
          onRenameConversation={handleRenameConversation}
          onExportConversation={handleExportConversation}
          onSelectWorkspace={handleSelectWorkspace}
          onCreateWorkspace={handleCreateWorkspace}
          onUpdateWorkspacePrompt={handleUpdateWorkspacePrompt}
          onUpdateWorkspaceSettings={handleUpdateWorkspaceSettings}
          onAttachDocument={handleAttachDocument}
          onAttachWebUrl={handleAttachWebUrl}
          onAttachNote={handleAttachNote}
          onToggleDocumentPin={handleToggleDocumentPin}
          onGetDocumentChunks={handleGetDocumentChunks}
          onDeleteDocument={handleDeleteDocument}
          onToggleRag={handleToggleRag}
          onAddMemory={handleAddMemory}
          onDeleteMemory={handleDeleteMemory}
          onDownloadModel={handleDownloadModel}
          onPauseDownload={handlePauseDownload}
          onResumeDownload={handleResumeDownload}
          onCancelDownload={handleCancelDownload}
          onLoadModel={handleLoadModel}
          onUnloadModel={handleUnloadModel}
          onDeleteModel={handleDeleteModel}
          onImportCustomModel={handleImportCustomModel}
          onSetExecutionMode={handleSetExecutionMode}
          onSaveRemoteConfig={handleSaveRemoteConfig}
          onFetchRemoteModels={handleFetchRemoteModels}
          onCompleteOnboarding={handleCompleteOnboarding}
          onReopenOnboarding={handleReopenOnboarding}
          onHaptic={handleHaptic}
        />
      </DomErrorBoundary>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#050507',
  },
  domContainer: {
    flex: 1,
    backgroundColor: '#050507',
  },
  errorFallback: {
    flex: 1,
    backgroundColor: '#050507',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#F4F4F5',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorMessage: {
    color: '#A1A1AA',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: '#16161B',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryLabel: {
    color: '#F4F4F5',
    fontSize: 13,
    fontWeight: '600',
  },
});
