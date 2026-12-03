import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Linking from 'expo-linking';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RNLlamaOAICompatibleMessage } from 'llama.rn';

import { useAppContext } from '@/context/AppContext';
import {
  addMessage,
  DEFAULT_QUERY_REFUSAL_RESPONSE,
  DEFAULT_SYSTEM_PROMPT,
  deleteMessageRecord,
  deleteMessagesAfter,
  listMessages,
  type MessageFeedback,
  MessageRecord,
  saveAiOutputReport,
  setMessageFeedback,
  toggleMessageBookmark,
  updateConversationTitle,
  updateMessageContent,
  updateMessageContinuation,
  type WorkspaceSettingsPatch,
} from '@/db/database';
import InfinityApp from '@/dom/InfinityApp';
import type { DomModelItem, ShellScreen } from '@/dom/bridge/types';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { authenticateWithBiometrics, getBiometricStatus } from '@/services/biometricLock';
import {
  compressHistoryCannonball,
  estimateTokenCount,
  resolveContextWindowLimit,
} from '@/services/contextCompressor';
import { computeInferenceProfile, evaluateModelFit } from '@/services/deviceProfile';
import { exportConversationFile, type ExportFormat } from '@/services/exportService';
import { HapticsService } from '@/services/haptics';
import {
  type ChatImageAttachment,
  pickImageAttachment,
  readAttachmentAsDataUrl,
} from '@/services/imageAttachment';
import { llmService } from '@/services/llmService';
import {
  buildMemoryExtractionPrompt,
  type ExtractedMemoryCandidate,
  formatMemoriesForPrompt,
  type MemoryScope,
  parseExtractedMemories,
} from '@/services/memoryService';
import { getAvailableDiskSpaceBytes } from '@/services/modelManager';
import { resolveRoutedTarget } from '@/services/modelRouter';
import { expandSystemPromptVariables } from '@/services/promptVariables';
import {
  type ExecutionMode,
  getProviderPreset,
  type RemoteChatMessage,
  remoteProvider,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';
import { speakMessageText, stopMessageSpeech } from '@/services/speechService';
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
  } = useAppContext();

  const insets = useSafeAreaInsets();
  const [activeScreen, setActiveScreen] = useState<ShellScreen>('home');
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const [pendingImage, setPendingImage] = useState<ChatImageAttachment | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState('Biometrics');
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [manualLocked, setManualLocked] = useState(false);
  const [sharedIncomingText, setSharedIncomingText] = useState<string | null>(null);
  const isLocked = biometricLockEnabled && (manualLocked || !sessionUnlocked);

  const lastFlushRef = useRef(0);
  const initialLockCheckedRef = useRef(false);
  const backgroundedAtRef = useRef<number | null>(null);
  const totalRamBytes = Device.totalMemory ?? null;

  /**
   * Batches native/SSE token callbacks onto a steady 65ms WebView bridge cadence
   * with a trailing flush so partial words never jump, stall, or leak `<think>`.
   */
  const createStreamFlusher = useCallback(() => {
    let latestText = '';
    let latestThinking = '';
    let timer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
      timer = null;
      lastFlushRef.current = Date.now();
      const parsed = parseThinkBlocks(latestText);
      const visibleText =
        parsed.isThinkingInFlight || parsed.thinking ? parsed.content : latestText;
      setStreamingThinking(latestThinking || parsed.thinking);
      setStreamingText(visibleText);
    };

    const onToken = (accumulated: string, thinking?: string) => {
      latestText = accumulated;
      latestThinking = thinking ?? '';
      const elapsed = Date.now() - lastFlushRef.current;
      if (elapsed >= 65) {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        flush();
      } else if (!timer) {
        timer = setTimeout(flush, 65 - elapsed);
      }
    };

    const dispose = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    return { onToken, dispose };
  }, []);

  useSpeechRecognitionEvent('start', () => {
    setIsListening(true);
    setSpeechError(null);
  });

  useSpeechRecognitionEvent('end', () => {
    setIsListening(false);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript?.trim() ?? '';
    if (transcript) {
      setLiveTranscript(transcript);
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    setIsListening(false);
    const msg = event.message || event.error || 'Voice recognition failed.';
    if (event.error !== 'aborted' && event.error !== 'no-speech') {
      setSpeechError(String(msg));
    }
  });

  useEffect(() => {
    const tag = 'infinity-generation';
    if (isGenerating) {
      void activateKeepAwakeAsync(tag).catch(() => {});
    } else {
      void deactivateKeepAwake(tag).catch(() => {});
    }
    return () => {
      void deactivateKeepAwake(tag).catch(() => {});
    };
  }, [isGenerating]);

  useEffect(() => {
    return () => {
      void stopMessageSpeech();
    };
  }, []);

  useEffect(() => {
    getBiometricStatus()
      .then((status) => {
        setBiometricAvailable(status.available);
        setBiometricLabel(status.label);
      })
      .catch(() => {});
  }, []);

  const triggerBiometricUnlock = useCallback(async () => {
    const res = await authenticateWithBiometrics('Unlock Infinity LLM');
    if (res.success) {
      setSessionUnlocked(true);
      setManualLocked(false);
      HapticsService.stamp();
    }
  }, []);

  useEffect(() => {
    if (!isReady || initialLockCheckedRef.current) return;
    initialLockCheckedRef.current = true;
    if (biometricLockEnabled) {
      authenticateWithBiometrics('Unlock Infinity LLM')
        .then((res) => {
          if (res.success) {
            setSessionUnlocked(true);
            setManualLocked(false);
            HapticsService.stamp();
          }
        })
        .catch(() => {});
    }
  }, [biometricLockEnabled, isReady]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
      } else if (nextState === 'active' && biometricLockEnabled && backgroundedAtRef.current) {
        const awayMs = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (awayMs > 5000) {
          setManualLocked(true);
          void triggerBiometricUnlock();
        }
      }
    });
    return () => sub.remove();
  }, [biometricLockEnabled, triggerBiometricUnlock]);

  useEffect(() => {
    const handleShareUrl = (url: string | null) => {
      if (!url) return;
      try {
        const parsed = Linking.parse(url);
        if (parsed.hostname === 'share' || parsed.path === 'share') {
          const shared = parsed.queryParams?.text;
          const textVal = Array.isArray(shared) ? shared[0] : shared;
          if (typeof textVal === 'string' && textVal.trim()) {
            const modeParam = parsed.queryParams?.mode;
            const prefix = modeParam === 'process_text' ? 'Explain or analyze:\n\n' : '';
            setSharedIncomingText(`${prefix}${textVal.trim()}`);
            setActiveScreen('chat');
          }
        }
      } catch {
        // Ignore malformed share URL
      }
    };

    Linking.getInitialURL().then(handleShareUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (event) => handleShareUrl(event.url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!activeConversationId) return;
    let active = true;
    listMessages(activeConversationId)
      .then((rows) => {
        if (active) setMessages(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeConversationId]);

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
      insets: {
        top: insets.top,
        bottom: insets.bottom,
        left: insets.left,
        right: insets.right,
      },
    };
  }, [insets.bottom, insets.left, insets.right, insets.top, reducedMotion, totalRamBytes]);

  const handleNavigate = useCallback(async (screen: ShellScreen) => {
    setActiveScreen(screen);
  }, []);

  const resolveEngineForTurn = useCallback(
    (
      queryText = '',
      hasImage = false
    ): {
      isRemote: boolean;
      effectiveRemoteConfig: RemoteProviderConfig;
      activeModelTag: string;
      routedNote: string | null;
    } | null => {
      const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
      const route = resolveRoutedTarget({
        query: queryText,
        hasImage,
        executionMode,
        remoteConfig,
        remoteConfigsByProvider,
        loadedModelId,
        localSupportsVision: localVisionReady,
        autoRoutingEnabled,
        workspaceOverrideJson: activeWorkspace?.provider_override_json,
      });

      const isRemote = route.executionMode === 'remote';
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
      if (!isRemote && hasImage && !localVisionReady) {
        Alert.alert(
          'Vision Model Required',
          'Load SmolVLM 500M Vision (with mmproj), or configure a Vision cloud provider (Gemini/OpenAI/Anthropic) so Smart Auto-Router handles images.',
          [
            { text: 'Open Providers', onPress: () => setActiveScreen('models') },
            { text: 'OK', style: 'cancel' },
          ]
        );
        return null;
      }
      if (isRemote) {
        const effConfig = route.remoteConfig;
        const preset = getProviderPreset(effConfig.providerId ?? 'ollama');
        const missingUrl = !effConfig.baseUrl.trim();
        const missingModel = !effConfig.modelName.trim();
        const missingKey = preset.requiresApiKey && !effConfig.apiKey?.trim();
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
        return {
          isRemote: true,
          effectiveRemoteConfig: effConfig,
          activeModelTag: `${effConfig.providerId ?? 'remote'}:${effConfig.modelName}`,
          routedNote: route.routedNote,
        };
      }
      return {
        isRemote: false,
        effectiveRemoteConfig: route.remoteConfig,
        activeModelTag: loadedModelId!,
        routedNote: route.routedNote,
      };
    },
    [
      activeWorkspaceId,
      autoRoutingEnabled,
      executionMode,
      loadedModelId,
      localVisionReady,
      remoteConfig,
      remoteConfigsByProvider,
      workspaces,
    ]
  );

  const executeCompletion = useCallback(
    async (
      convId: string,
      history: MessageRecord[],
      queryText: string,
      isRemote: boolean,
      activeModelTag: string,
      effectiveRemoteConfig: RemoteProviderConfig,
      routedNote: string | null = null
    ) => {
      setChatError(null);
      setIsGenerating(true);
      setStreamingText('');
      setStreamingThinking('');
      lastFlushRef.current = 0;

      const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
      const rawBaseSystem = activeWorkspace?.system_prompt || DEFAULT_SYSTEM_PROMPT;
      const baseSystem = expandSystemPromptVariables(
        rawBaseSystem,
        {
          workspaceName: activeWorkspace?.name ?? 'Personal',
          modelName: activeModelTag,
          docsCount: documents.length,
          inferenceTier: deviceStats.inferenceTier,
        },
        promptVariables
      );
      const temperature = activeWorkspace?.temperature ?? 0.7;
      const historyWindow = activeWorkspace?.history_window ?? 12;
      const memoriesBlock = formatMemoriesForPrompt(memories);
      const limitTokens = resolveContextWindowLimit(
        isRemote ? 'remote' : 'local',
        totalRamBytes,
        effectiveRemoteConfig.providerId,
        effectiveRemoteConfig.modelName
      );
      const maxRagChars = Math.min(4800, Math.max(1200, Math.floor(limitTokens * 1.4)));
      const rag = await retrieveRagForQuery(
        queryText,
        history.map((m) => ({ role: m.role, content: m.content })),
        maxRagChars
      );

      if (rag.queryModeNoMatch) {
        const customRefusal = activeWorkspace?.query_refusal_response?.trim();
        const refusalMsg = await addMessage(
          convId,
          'assistant',
          customRefusal || DEFAULT_QUERY_REFUSAL_RESPONSE,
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

      const preSystem = [baseSystem, memoriesBlock, rag.systemContext].filter(Boolean).join('\n\n');
      const systemOverheadTokens = estimateTokenCount(preSystem) + 48;
      const historyBudget = Math.max(
        180,
        Math.floor(limitTokens * 0.72) - systemOverheadTokens
      );

      const windowSlice = history.slice(-historyWindow);
      const compressed = compressHistoryCannonball(
        windowSlice.map((m) => ({
          role: m.role,
          content: m.content,
          hasImage: Boolean(m.image_uri || m.image_data_url),
        })),
        historyBudget,
        4
      );
      const keptSlice = windowSlice.slice(-compressed.keptMessages.length);
      const combinedSystem = [preSystem, compressed.summaryBlock].filter(Boolean).join('\n\n');
      const promptTokensEstimate = estimateTokenCount(combinedSystem) + compressed.estimatedTokens;

      const mediaPaths: string[] = [];
      const localPromptMessages: RNLlamaOAICompatibleMessage[] = [
        { role: 'system', content: combinedSystem },
        ...keptSlice.map((m, idx) => {
          const textContent = compressed.keptMessages[idx]?.content ?? m.content;
          if (!isRemote && m.role === 'user' && m.image_uri && localVisionReady) {
            mediaPaths.push(m.image_uri.replace(/^file:\/\//, ''));
          }
          return {
            role: m.role,
            content: textContent,
          };
        }),
      ];
      const remotePromptMessages: RemoteChatMessage[] = [
        { role: 'system', content: combinedSystem },
        ...(await Promise.all(
          keptSlice.map(async (m, idx): Promise<RemoteChatMessage> => {
            const textContent = compressed.keptMessages[idx]?.content ?? m.content;
            if ((m.image_uri || m.image_data_url) && m.role === 'user') {
              const resolvedUrl = await readAttachmentAsDataUrl(m.image_uri, m.image_data_url);
              if (resolvedUrl) {
                return {
                  role: 'user',
                  content: [
                    { type: 'text', text: textContent || 'Describe this image.' },
                    { type: 'image_url', image_url: { url: resolvedUrl } },
                  ],
                };
              }
            }
            return { role: m.role, content: textContent };
          })
        )),
      ];

      const startedAt = Date.now();
      const flusher = createStreamFlusher();
      try {
        const result = isRemote
          ? await remoteProvider.streamReply(
              effectiveRemoteConfig,
              remotePromptMessages,
              flusher.onToken,
              temperature,
              { reasoningEffort }
            )
          : await llmService.generateReply(localPromptMessages, flusher.onToken, temperature, {
              reasoningEffort,
              mediaPaths,
            });

        const durationMs = Date.now() - startedAt;
        const hasThinkTag = /<think>/i.test(result.text);
        const persistedContent =
          result.thinking && !hasThinkTag
            ? `<think>\n${result.thinking}\n</think>\n\n${result.text || ''}`
            : result.text || '(Empty response)';

        const assistantMsg = await addMessage(
          convId,
          'assistant',
          persistedContent.trim(),
          activeModelTag,
          result.tokensPerSecond,
          rag.citations,
          durationMs,
          null,
          null,
          {
            isTruncated: Boolean(result.isTruncated),
            promptTokens: promptTokensEstimate,
            completionTokens: result.tokensPredicted,
            routedNote,
          }
        );
        setMessages((prev) => [...prev, assistantMsg]);
        HapticsService.tick();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to generate reply.';
        setChatError(message);
      } finally {
        flusher.dispose();
        setStreamingText('');
        setStreamingThinking('');
        setIsGenerating(false);
      }
    },
    [
      activeWorkspaceId,
      createStreamFlusher,
      deviceStats.inferenceTier,
      documents.length,
      localVisionReady,
      memories,
      promptVariables,
      reasoningEffort,
      retrieveRagForQuery,
      totalRamBytes,
      workspaces,
    ]
  );

  const handlePickImage = useCallback(async (source: 'library' | 'camera' = 'library') => {
    try {
      const picked = await pickImageAttachment(source);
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

  const handleCopyText = useCallback(async (text: string) => {
    await Clipboard.setStringAsync(text);
    HapticsService.selection();
  }, []);

  const handleSpeakMessage = useCallback(
    async (messageId: string, text: string) => {
      HapticsService.selection();
      if (speakingMessageId === messageId) {
        await stopMessageSpeech();
        setSpeakingMessageId(null);
        return;
      }
      setSpeakingMessageId(messageId);
      const started = await speakMessageText(text, {
        onDone: () => setSpeakingMessageId((prev) => (prev === messageId ? null : prev)),
        onError: () => setSpeakingMessageId((prev) => (prev === messageId ? null : prev)),
      });
      if (!started) {
        setSpeakingMessageId(null);
      }
    },
    [speakingMessageId]
  );

  const handleStopSpeaking = useCallback(async () => {
    await stopMessageSpeech();
    setSpeakingMessageId(null);
  }, []);

  const handleStartListening = useCallback(async () => {
    setSpeechError(null);
    setLiveTranscript('');
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setSpeechError('Microphone and speech recognition permissions are required.');
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: true,
        maxAlternatives: 1,
      });
      HapticsService.tick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Speech recognition unavailable.';
      setSpeechError(msg);
      setIsListening(false);
    }
  }, []);

  const handleStopListening = useCallback(async () => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      setIsListening(false);
    }
  }, []);

  const handleSendMessage = useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      const attachedImage = pendingImage;
      if ((!trimmed && !attachedImage) || isGenerating) return;

      const engine = resolveEngineForTurn(trimmed, Boolean(attachedImage));
      if (!engine) return;

      const effectiveText = trimmed || 'Analyze this image.';
      const isNewThread = !activeConversationId;
      const convId = activeConversationId ?? (await startNewConversation()).id;
      const userMsg = await addMessage(
        convId,
        'user',
        effectiveText,
        engine.activeModelTag,
        null,
        undefined,
        null,
        attachedImage?.thumbDataUrl ?? null,
        attachedImage?.fileUri ?? null
      );
      setPendingImage(null);
      setSharedIncomingText(null);
      const baseHistory = isNewThread ? [] : messages;
      const updatedHistory = [...baseHistory, userMsg];
      setMessages(updatedHistory);

      if (baseHistory.length === 0) {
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
        engine.activeModelTag,
        engine.effectiveRemoteConfig,
        engine.routedNote
      );
    },
    [
      activeConversationId,
      executeCompletion,
      isGenerating,
      messages,
      pendingImage,
      refreshConversations,
      resolveEngineForTurn,
      startNewConversation,
    ]
  );

  const handleRegenerateLast = useCallback(async () => {
    if (isGenerating || !activeConversationId || messages.length === 0) return;

    let nextHistory = [...messages];
    const last = nextHistory[nextHistory.length - 1];
    if (last?.role === 'assistant') {
      await deleteMessageRecord(last.id);
      nextHistory = nextHistory.slice(0, -1);
      setMessages(nextHistory);
    }

    const lastUser = [...nextHistory].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;

    const engine = resolveEngineForTurn(
      lastUser.content,
      Boolean(lastUser.image_uri || lastUser.image_data_url)
    );
    if (!engine) return;

    await executeCompletion(
      activeConversationId,
      nextHistory,
      lastUser.content,
      engine.isRemote,
      engine.activeModelTag,
      engine.effectiveRemoteConfig,
      engine.routedNote
    );
  }, [activeConversationId, executeCompletion, isGenerating, messages, resolveEngineForTurn]);

  const handleEditMessageAndResend = useCallback(
    async (messageId: string, newContent: string) => {
      const trimmed = newContent.trim();
      if (!trimmed || isGenerating || !activeConversationId) return;

      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const target = messages[idx];
      const engine = resolveEngineForTurn(
        trimmed,
        Boolean(target.image_uri || target.image_data_url)
      );
      if (!engine) return;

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
        engine.activeModelTag,
        engine.effectiveRemoteConfig,
        engine.routedNote
      );
    },
    [activeConversationId, executeCompletion, isGenerating, messages, resolveEngineForTurn]
  );

  const handleContinueTruncatedMessage = useCallback(
    async (messageId: string) => {
      if (isGenerating || !activeConversationId) return;
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const target = messages[idx];
      const engine = resolveEngineForTurn(target.content, false);
      if (!engine) return;

      setChatError(null);
      setIsGenerating(true);
      setStreamingText('');
      setStreamingThinking('');
      lastFlushRef.current = 0;

      const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
      const temperature = activeWorkspace?.temperature ?? 0.7;
      const systemPrompt = activeWorkspace?.system_prompt || DEFAULT_SYSTEM_PROMPT;
      const continuationPrompt =
        'Continue your previous response cleanly from the exact point it stopped without repeating prior text.';

      const promptMsgs = [
        { role: 'system' as const, content: systemPrompt },
        ...messages.slice(Math.max(0, idx - 3), idx + 1).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user' as const, content: continuationPrompt },
      ];

      const flusher = createStreamFlusher();
      try {
        const result = engine.isRemote
          ? await remoteProvider.streamReply(
              engine.effectiveRemoteConfig,
              promptMsgs,
              flusher.onToken,
              temperature,
              { reasoningEffort }
            )
          : await llmService.generateReply(promptMsgs, flusher.onToken, temperature, {
              reasoningEffort,
            });

        const addition = result.text.trim();
        const combinedContent = addition
          ? `${target.content.trimEnd()}\n\n${addition}`
          : target.content;
        const totalPred = (target.completion_tokens ?? 0) + (result.tokensPredicted ?? 0);

        await updateMessageContinuation(
          messageId,
          combinedContent,
          Boolean(result.isTruncated),
          totalPred
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  content: combinedContent,
                  is_truncated: result.isTruncated ? 1 : 0,
                  completion_tokens: totalPred,
                }
              : m
          )
        );
        HapticsService.tick();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to continue response.';
        setChatError(message);
      } finally {
        flusher.dispose();
        setStreamingText('');
        setStreamingThinking('');
        setIsGenerating(false);
      }
    },
    [
      activeConversationId,
      activeWorkspaceId,
      createStreamFlusher,
      isGenerating,
      messages,
      reasoningEffort,
      resolveEngineForTurn,
      workspaces,
    ]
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

  const handleEditAssistantMessage = useCallback(
    async (messageId: string, newContent: string) => {
      const trimmed = newContent.trim();
      if (!trimmed || isGenerating) return;
      await updateMessageContent(messageId, trimmed);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: trimmed } : m)));
      HapticsService.tick();
    },
    [isGenerating]
  );

  const handleToggleMessageBookmark = useCallback(
    async (messageId: string, bookmarked: boolean) => {
      await toggleMessageBookmark(messageId, bookmarked);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, is_bookmarked: bookmarked ? 1 : 0 } : m))
      );
      HapticsService.selection();
    },
    []
  );

  const handleSetMessageFeedback = useCallback(
    async (messageId: string, feedback: MessageFeedback) => {
      await setMessageFeedback(messageId, feedback);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback } : m)));
      HapticsService.selection();
    },
    []
  );

  const handleReportAiOutput = useCallback(
    async (messageId: string, reason: string) => {
      if (!activeConversationId) return;
      const msg = messages.find((m) => m.id === messageId);
      await saveAiOutputReport(messageId, activeConversationId, reason, msg?.content ?? '');
      HapticsService.stamp();
    },
    [activeConversationId, messages]
  );

  const handleForkConversation = useCallback(
    async (messageId: string) => {
      if (isGenerating) return;
      await forkConversation(messageId);
      HapticsService.stamp();
    },
    [forkConversation, isGenerating]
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
      if (id !== activeConversationId) {
        setMessages([]);
        setChatError(null);
      }
      selectConversation(id);
    },
    [activeConversationId, selectConversation]
  );

  const handleNewConversation = useCallback(async () => {
    selectConversation(null);
    setMessages([]);
    setChatError(null);
  }, [selectConversation]);

  const handleClearConversation = useCallback(async () => {
    await clearActiveConversation();
    setMessages([]);
    HapticsService.tick();
  }, [clearActiveConversation]);

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      await removeConversation(id);
      if (id === activeConversationId) {
        setMessages([]);
        setChatError(null);
      }
    },
    [activeConversationId, removeConversation]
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
      setMessages([]);
      setChatError(null);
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

  const handleRenameWorkspace = useCallback(
    async (workspaceId: string, name: string) => {
      await renameWorkspace(workspaceId, name);
      HapticsService.stamp();
    },
    [renameWorkspace]
  );

  const handleDeleteWorkspace = useCallback(
    async (workspaceId: string) => {
      try {
        await deleteWorkspace(workspaceId);
        HapticsService.stamp();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to delete workspace.';
        Alert.alert('Workspace Error', message);
      }
    },
    [deleteWorkspace]
  );

  const handleDeletePromptHistory = useCallback(
    async (id: string) => {
      await deletePromptHistoryItem(id);
    },
    [deletePromptHistoryItem]
  );

  const handleSavePromptVariable = useCallback(
    async (key: string, value: string) => {
      await savePromptVariable(key, value);
      HapticsService.stamp();
    },
    [savePromptVariable]
  );

  const handleDeletePromptVariable = useCallback(
    async (key: string) => {
      await deletePromptVariable(key);
    },
    [deletePromptVariable]
  );

  const handleSaveSlashPreset = useCallback(
    async (input: { id?: string; command: string; prompt: string; description?: string }) => {
      await saveSlashPreset(input);
      HapticsService.stamp();
    },
    [saveSlashPreset]
  );

  const handleDeleteSlashPreset = useCallback(
    async (id: string) => {
      await deleteSlashPreset(id);
    },
    [deleteSlashPreset]
  );

  const handleUpdateMemory = useCallback(
    async (memoryId: string, content: string) => {
      await updateMemory(memoryId, content);
      HapticsService.stamp();
    },
    [updateMemory]
  );

  const handleToggleMemoryScope = useCallback(
    async (memoryId: string, nextScope: MemoryScope) => {
      await toggleMemoryScope(memoryId, nextScope);
      HapticsService.selection();
    },
    [toggleMemoryScope]
  );

  const handleExtractMemories = useCallback(async (): Promise<ExtractedMemoryCandidate[]> => {
    if (messages.length === 0) return [];
    const engine = resolveEngineForTurn('', false);
    if (!engine) return [];
    const extractionMsgs = buildMemoryExtractionPrompt(
      messages.map((m) => ({ role: m.role, content: m.content })),
      memories
    );
    const result = engine.isRemote
      ? await remoteProvider.streamReply(engine.effectiveRemoteConfig, extractionMsgs, () => {}, 0.2)
      : await llmService.generateReply(extractionMsgs, () => {}, 0.2);
    return parseExtractedMemories(result.text, memories);
  }, [memories, messages, resolveEngineForTurn]);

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

  const handleSetBiometricLockEnabled = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const status = await getBiometricStatus();
        if (!status.available) {
          Alert.alert(
            'Biometrics Unavailable',
            'Set up fingerprint, face unlock, or a device passcode in Android Settings first.'
          );
          return;
        }
        const check = await authenticateWithBiometrics('Confirm Biometric Lock for Infinity LLM');
        if (!check.success) return;
        setSessionUnlocked(true);
        setManualLocked(false);
      }
      await setBiometricLockEnabled(enabled);
      HapticsService.stamp();
    },
    [setBiometricLockEnabled]
  );

  const handleClearSharedIncomingText = useCallback(async () => {
    setSharedIncomingText(null);
  }, []);

  const handleWipeAllData = useCallback(async () => {
    await wipeAllData();
    setMessages([]);
    setPendingImage(null);
    setChatError(null);
    HapticsService.stamp();
  }, [wipeAllData]);

  const handleHaptic = useCallback(async (type: 'tick' | 'pulse' | 'stamp' | 'selection') => {
    await HapticsService.trigger(type);
  }, []);

  const visibleMessages = useMemo(
    () => (activeConversationId ? messages : []),
    [activeConversationId, messages]
  );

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
          localVisionReady={localVisionReady}
          reasoningEffort={reasoningEffort}
          autoRoutingEnabled={autoRoutingEnabled}
          biometricLockEnabled={biometricLockEnabled}
          biometricAvailable={biometricAvailable}
          biometricLabel={biometricLabel}
          sharedIncomingText={sharedIncomingText}
          models={domModels}
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          documents={documents}
          memories={memories}
          promptHistory={promptHistory}
          promptVariables={promptVariables}
          slashPresets={slashPresets}
          isIndexingDocument={isIndexingDocument}
          ragEnabled={ragEnabled}
          conversations={conversations}
          activeConversationId={activeConversationId}
          messages={visibleMessages}
          isGenerating={isGenerating}
          streamingText={streamingText}
          streamingThinking={streamingThinking}
          pendingImage={
            pendingImage
              ? {
                  id: pendingImage.id,
                  filename: pendingImage.filename,
                  dataUrl: pendingImage.thumbDataUrl,
                  fileUri: pendingImage.fileUri,
                }
              : null
          }
          chatError={chatError}
          speakingMessageId={speakingMessageId}
          speechRecognition={{
            isListening,
            liveTranscript,
            error: speechError,
          }}
          device={deviceStats}
          onNavigate={handleNavigate}
          onSendMessage={handleSendMessage}
          onPickImage={handlePickImage}
          onClearPendingImage={handleClearPendingImage}
          onCopyText={handleCopyText}
          onSpeakMessage={handleSpeakMessage}
          onStopSpeaking={handleStopSpeaking}
          onStartListening={handleStartListening}
          onStopListening={handleStopListening}
          onEditMessageAndResend={handleEditMessageAndResend}
          onEditAssistantMessage={handleEditAssistantMessage}
          onContinueTruncatedMessage={handleContinueTruncatedMessage}
          onToggleMessageBookmark={handleToggleMessageBookmark}
          onSetMessageFeedback={handleSetMessageFeedback}
          onReportAiOutput={handleReportAiOutput}
          onForkConversation={handleForkConversation}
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
          onRenameWorkspace={handleRenameWorkspace}
          onDeleteWorkspace={handleDeleteWorkspace}
          onUpdateWorkspacePrompt={handleUpdateWorkspacePrompt}
          onUpdateWorkspaceSettings={handleUpdateWorkspaceSettings}
          onDeletePromptHistory={handleDeletePromptHistory}
          onSavePromptVariable={handleSavePromptVariable}
          onDeletePromptVariable={handleDeletePromptVariable}
          onSaveSlashPreset={handleSaveSlashPreset}
          onDeleteSlashPreset={handleDeleteSlashPreset}
          onAttachDocument={handleAttachDocument}
          onAttachWebUrl={handleAttachWebUrl}
          onAttachNote={handleAttachNote}
          onToggleDocumentPin={handleToggleDocumentPin}
          onGetDocumentChunks={handleGetDocumentChunks}
          onDeleteDocument={handleDeleteDocument}
          onToggleRag={handleToggleRag}
          onAddMemory={handleAddMemory}
          onUpdateMemory={handleUpdateMemory}
          onToggleMemoryScope={handleToggleMemoryScope}
          onExtractMemories={handleExtractMemories}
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
          onSetReasoningEffort={setReasoningEffort}
          onSetAutoRoutingEnabled={setAutoRoutingEnabled}
          onSetBiometricLockEnabled={handleSetBiometricLockEnabled}
          onWipeAllData={handleWipeAllData}
          onClearSharedIncomingText={handleClearSharedIncomingText}
          onHaptic={handleHaptic}
        />
      </DomErrorBoundary>
      {isLocked && (
        <View style={styles.lockOverlay}>
          <Text style={styles.lockTitle}>Infinity LLM Locked</Text>
          <Text style={styles.lockSubtitle}>
            Verify with {biometricLabel} to unlock your private workspaces and API keys.
          </Text>
          <Pressable
            onPress={() => {
              void triggerBiometricUnlock();
            }}
            style={styles.unlockButton}>
            <Text style={styles.unlockLabel}>Unlock</Text>
          </Pressable>
        </View>
      )}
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
  lockOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#050507',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    zIndex: 50,
  },
  lockTitle: {
    color: '#F4F4F5',
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  lockSubtitle: {
    color: '#A1A1AA',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    maxWidth: 280,
  },
  unlockButton: {
    borderRadius: 999,
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 28,
    paddingVertical: 12,
  },
  unlockLabel: {
    color: '#050507',
    fontSize: 14,
    fontWeight: '600',
  },
});
