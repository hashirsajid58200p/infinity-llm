import type { LocalModelSpec } from '@/constants/models';
import type {
  ConversationRecord,
  DocumentRecord,
  MessageRecord,
  WorkspaceChatMode,
  WorkspaceRecord,
} from '@/db/database';
import type { ModelFitStatus } from '@/services/deviceProfile';
import type { ExportFormat } from '@/services/exportService';
import type { MemoryItem, MemoryScope } from '@/services/memoryService';
import type { StoredChunkRow } from '@/services/rag/vectorSearch';
import type { ExecutionMode, RemoteProviderConfig, RemoteProviderId } from '@/services/remoteProvider';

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

export interface DomDeviceStats {
  totalRamBytes: number | null;
  availableDiskBytes: number;
  inferenceTier: string;
  platform: string;
  reducedMotion: boolean;
}

export interface DomPendingImage {
  id: string;
  filename: string;
  dataUrl: string;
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
  models: DomModelItem[];
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  documents: DocumentRecord[];
  memories: MemoryItem[];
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
  device: DomDeviceStats;
}

/**
 * Async action callbacks exposed from Native layer -> Expo `"use dom"` UI.
 */
export interface DomActions {
  onNavigate: (screen: ShellScreen) => Promise<void>;
  onSendMessage: (prompt: string) => Promise<void>;
  onPickImage: () => Promise<void>;
  onClearPendingImage: () => Promise<void>;
  onEditMessageAndResend: (messageId: string, newContent: string) => Promise<void>;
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
    }
  ) => Promise<void>;
  onAttachDocument: () => Promise<void>;
  onAttachWebUrl: (url: string) => Promise<void>;
  onAttachNote: (title: string, content: string) => Promise<void>;
  onToggleDocumentPin: (documentId: string, pinned: boolean) => Promise<void>;
  onGetDocumentChunks: (documentId: string) => Promise<StoredChunkRow[]>;
  onDeleteDocument: (documentId: string) => Promise<void>;
  onToggleRag: (enabled: boolean) => Promise<void>;
  onAddMemory: (content: string, scope?: MemoryScope) => Promise<void>;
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
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => Promise<void>;
}
