import type { LocalModelSpec } from '@/constants/models';
import type {
  ConversationRecord,
  DocumentRecord,
  MessageFeedback,
  MessageRecord,
  WorkspaceChatMode,
  WorkspaceRecord,
} from '@/db/database';
import type { ModelFitStatus } from '@/services/deviceProfile';
import type { ExportFormat } from '@/services/exportService';
import type { ExtractedMemoryCandidate, MemoryItem, MemoryScope } from '@/services/memoryService';
import type { PromptHistoryRecord, PromptVariableRecord } from '@/services/promptVariables';
import type { StoredChunkRow } from '@/services/rag/vectorSearch';
import type { ExecutionMode, ReasoningEffort, RemoteProviderConfig, RemoteProviderId } from '@/services/remoteProvider';
import type { SlashPresetRecord } from '@/services/slashCommands';

export type ShellScreen = 'onboarding' | 'home' | 'chat' | 'orb' | 'models';

export interface DomDownloadProgress {
  progress: number;
  bytesWritten: number;
  totalBytes: number;
  isPaused: boolean;
}

export interface DomModelItem extends LocalModelSpec {
  isDownloaded: boolean;
  downloadedSizeBytes?: number;
  isLoaded: boolean;
  isLoading: boolean;
  loadProgress: number;
  fitStatus: ModelFitStatus;
  fitReason: string;
  downloadState?: DomDownloadProgress;
}

export interface DomSafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface DomDeviceStats {
  totalRamBytes: number | null;
  availableDiskBytes: number;
  inferenceTier: string;
  platform: string;
  reducedMotion: boolean;
  insets: DomSafeInsets;
}

export interface DomSpeechRecognitionState {
  isListening: boolean;
  liveTranscript: string;
  error: string | null;
}

export interface DomPendingImage {
  id: string;
  filename: string;
  dataUrl: string;
  fileUri?: string;
}

/**
 * Snapshot passed from Native layer -> single Expo `"use dom"` WebView shell.
 * Kept JSON-serializable so Expo DOM prop diffs remain lightweight.
 */
export interface NativeToDomState {
  isReady: boolean;
  onboardingComplete: boolean;
  activeScreen: ShellScreen;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  remoteModels: string[];
  activeModelId: string | null;
  loadingModelId: string | null;
  modelLoadProgress: number;
  localVisionReady: boolean;
  reasoningEffort: ReasoningEffort;
  autoRoutingEnabled: boolean;
  biometricLockEnabled: boolean;
  biometricAvailable: boolean;
  biometricLabel: string;
  sharedIncomingText: string | null;
  models: DomModelItem[];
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
  messages: MessageRecord[];
  isGenerating: boolean;
  streamingText: string;
  streamingThinking: string;
  pendingImage: DomPendingImage | null;
  chatError: string | null;
  speakingMessageId: string | null;
  speechRecognition: DomSpeechRecognitionState;
  device: DomDeviceStats;
}

/**
 * Async action callbacks exposed from Native layer -> Expo `"use dom"` UI.
 */
export interface DomActions {
  onNavigate: (screen: ShellScreen) => Promise<void>;
  onSendMessage: (prompt: string) => Promise<void>;
  onPickImage: (source?: 'library' | 'camera') => Promise<void>;
  onClearPendingImage: () => Promise<void>;
  onCopyText: (text: string) => Promise<void>;
  onSpeakMessage: (messageId: string, text: string) => Promise<void>;
  onStopSpeaking: () => Promise<void>;
  onStartListening: () => Promise<void>;
  onStopListening: () => Promise<void>;
  onEditMessageAndResend: (messageId: string, newContent: string) => Promise<void>;
  onEditAssistantMessage: (messageId: string, newContent: string) => Promise<void>;
  onContinueTruncatedMessage: (messageId: string) => Promise<void>;
  onToggleMessageBookmark: (messageId: string, bookmarked: boolean) => Promise<void>;
  onSetMessageFeedback: (messageId: string, feedback: MessageFeedback) => Promise<void>;
  onReportAiOutput: (messageId: string, reason: string) => Promise<void>;
  onForkConversation: (messageId: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onRegenerateLast: () => Promise<void>;
  onDismissError: () => Promise<void>;
  onStopGeneration: () => Promise<void>;
  onSelectConversation: (conversationId: string) => Promise<void>;
  onNewConversation: () => Promise<void>;
  onClearConversation: () => Promise<void>;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  onRenameConversation: (conversationId: string, title: string) => Promise<void>;
  onExportConversation: (format?: ExportFormat) => Promise<void>;
  onSelectWorkspace: (workspaceId: string) => Promise<void>;
  onCreateWorkspace: (name: string, systemPrompt?: string) => Promise<void>;
  onRenameWorkspace: (workspaceId: string, name: string) => Promise<void>;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onUpdateWorkspacePrompt: (workspaceId: string, systemPrompt: string) => Promise<void>;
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
      suggestedPromptsJson?: string | null;
      providerOverrideJson?: string | null;
    }
  ) => Promise<void>;
  onDeletePromptHistory: (id: string) => Promise<void>;
  onSavePromptVariable: (key: string, value: string) => Promise<void>;
  onDeletePromptVariable: (key: string) => Promise<void>;
  onSaveSlashPreset: (input: {
    id?: string;
    command: string;
    prompt: string;
    description?: string;
  }) => Promise<void>;
  onDeleteSlashPreset: (id: string) => Promise<void>;
  onAttachDocument: () => Promise<void>;
  onAttachWebUrl: (url: string) => Promise<void>;
  onAttachNote: (title: string, content: string) => Promise<void>;
  onToggleDocumentPin: (documentId: string, pinned: boolean) => Promise<void>;
  onGetDocumentChunks: (documentId: string) => Promise<StoredChunkRow[]>;
  onDeleteDocument: (documentId: string) => Promise<void>;
  onToggleRag: (enabled: boolean) => Promise<void>;
  onAddMemory: (content: string, scope?: MemoryScope) => Promise<void>;
  onUpdateMemory: (memoryId: string, content: string) => Promise<void>;
  onToggleMemoryScope: (memoryId: string, nextScope: MemoryScope) => Promise<void>;
  onExtractMemories: () => Promise<ExtractedMemoryCandidate[]>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  onDownloadModel: (modelId: string) => Promise<void>;
  onPauseDownload: (modelId: string) => Promise<void>;
  onResumeDownload: (modelId: string) => Promise<void>;
  onCancelDownload: (modelId: string) => Promise<void>;
  onLoadModel: (modelId: string) => Promise<void>;
  onUnloadModel: () => Promise<void>;
  onDeleteModel: (modelId: string) => Promise<void>;
  onImportCustomModel: (url: string, name?: string) => Promise<void>;
  onSetExecutionMode: (mode: ExecutionMode) => Promise<void>;
  onSaveRemoteConfig: (config: RemoteProviderConfig) => Promise<void>;
  onFetchRemoteModels: (
    baseUrl: string,
    apiKey?: string,
    providerId?: RemoteProviderId
  ) => Promise<void>;
  onCompleteOnboarding: () => Promise<void>;
  onReopenOnboarding: () => Promise<void>;
  onSetReasoningEffort: (effort: ReasoningEffort) => Promise<void>;
  onSetAutoRoutingEnabled: (enabled: boolean) => Promise<void>;
  onSetBiometricLockEnabled: (enabled: boolean) => Promise<void>;
  onWipeAllData: () => Promise<void>;
  onClearSharedIncomingText: () => Promise<void>;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => Promise<void>;
}
