'use dom';

import React, { useState } from 'react';
import './styles/infinity.css';

import type { DomActions, NativeToDomState } from '@/dom/bridge/types';
import { HistorySheet } from '@/dom/overlays/HistorySheet';
import { ChatThreadView } from '@/dom/screens/ChatThreadView';
import { HomeCanvas } from '@/dom/screens/HomeCanvas';
import { ModelHubView } from '@/dom/screens/ModelHubView';
import { OnboardingView } from '@/dom/screens/OnboardingView';
import { OrbFocusView } from '@/dom/screens/OrbFocusView';
import { getProviderPreset } from '@/services/remoteProvider';
import { parseSlashCommand } from '@/services/slashCommands';

export type InfinityAppProps = NativeToDomState &
  DomActions & {
    dom?: import('expo/dom').DOMProps;
  };

export default function InfinityApp({
  activeScreen,
  executionMode,
  remoteConfig,
  remoteConfigsByProvider,
  remoteModels,
  activeModelId,
  loadingModelId,
  models,
  workspaces,
  activeWorkspaceId,
  documents,
  memories,
  isIndexingDocument,
  ragEnabled,
  conversations,
  activeConversationId,
  messages,
  isGenerating,
  streamingText,
  streamingThinking,
  pendingImage,
  chatError,
  device,
  onNavigate,
  onSendMessage,
  onPickImage,
  onClearPendingImage,
  onEditMessageAndResend,
  onDeleteMessage,
  onRegenerateLast,
  onDismissError,
  onStopGeneration,
  onSelectConversation,
  onNewConversation,
  onClearConversation,
  onDeleteConversation,
  onRenameConversation,
  onExportConversation,
  onSelectWorkspace,
  onCreateWorkspace,
  onUpdateWorkspaceSettings,
  onAttachDocument,
  onAttachWebUrl,
  onAttachNote,
  onToggleDocumentPin,
  onGetDocumentChunks,
  onDeleteDocument,
  onToggleRag,
  onAddMemory,
  onDeleteMemory,
  onDownloadModel,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onLoadModel,
  onUnloadModel,
  onDeleteModel,
  onImportCustomModel,
  onSetExecutionMode,
  onSaveRemoteConfig,
  onFetchRemoteModels,
  onCompleteOnboarding,
  onReopenOnboarding,
  onHaptic,
}: InfinityAppProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const activeModel = models.find((m) => m.id === activeModelId) ?? null;
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const remotePreset = getProviderPreset(remoteConfig.providerId ?? 'ollama');

  const showToast = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleDictate = () =>
    new Promise<string | void>((resolve) => {
      const w = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
        };
      };
      const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
      if (!Recognition) {
        showToast('Voice dictation requires a native mic build or Chrome web.');
        resolve();
        return;
      }
      try {
        const rec = new Recognition();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        let settled = false;
        rec.onresult = (ev) => {
          if (settled) return;
          settled = true;
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
          resolve(transcript || undefined);
        };
        rec.onerror = () => {
          if (settled) return;
          settled = true;
          showToast('Microphone access unavailable.');
          resolve();
        };
        rec.onend = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        rec.start();
      } catch {
        showToast('Unable to start voice dictation.');
        resolve();
      }
    });

  const switchToModel = async (selectedModelId?: string): Promise<boolean> => {
    if (!selectedModelId) return true;
    if (selectedModelId.startsWith('remote:')) {
      if (executionMode !== 'remote') {
        await onSetExecutionMode('remote');
      }
      return true;
    }
    if (executionMode !== 'local' || selectedModelId !== activeModelId) {
      const picked = models.find((m) => m.id === selectedModelId);
      if (picked && picked.role !== 'embedding') {
        await onSetExecutionMode('local');
        if (picked.isDownloaded && !picked.isLoaded) {
          await onLoadModel(selectedModelId);
        } else if (!picked.isDownloaded) {
          await onNavigate('models');
          return false;
        }
      }
    }
    return true;
  };

  const handlePromptDispatch = async (rawText: string, selectedModelId?: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const cmd = parseSlashCommand(trimmed);
    switch (cmd.type) {
      case 'new':
        await onNewConversation();
        await onNavigate('chat');
        showToast('Started a new thread');
        return;
      case 'clear':
        await onClearConversation();
        showToast('Cleared current thread');
        return;
      case 'models':
        await onNavigate('models');
        return;
      case 'orb':
        await onNavigate('orb');
        return;
      case 'export':
        await onExportConversation(cmd.format);
        return;
      case 'rag':
        await onToggleRag(cmd.enabled);
        showToast(`Document RAG ${cmd.enabled ? 'enabled' : 'paused'}`);
        return;
      case 'remember':
        await onAddMemory(cmd.content, 'workspace');
        showToast('Saved memory');
        return;
      case 'stats': {
        const tpsList = messages
          .map((m) => m.tokens_per_sec)
          .filter((v): v is number => typeof v === 'number' && v > 0);
        const avgTps =
          tpsList.length > 0
            ? (tpsList.reduce((a, b) => a + b, 0) / tpsList.length).toFixed(1)
            : 'N/A';
        const engineLabel =
          executionMode === 'remote'
            ? `${remotePreset.shortName} · ${remoteConfig.modelName || 'Unset'}`
            : activeModel?.name ?? 'No model';
        showToast(
          `${engineLabel} · ${documents.length} docs · ${memories.length} memories · Avg ${avgTps} tok/s`
        );
        return;
      }
      case 'summarize': {
        if (activeScreen === 'home') await onNavigate('chat');
        await onSendMessage(
          'Summarize the key points from our current conversation and attached workspace documents concisely.'
        );
        return;
      }
      case 'none':
        break;
    }

    const ready = await switchToModel(selectedModelId);
    if (!ready) return;

    if (activeScreen === 'home') {
      await onNavigate('chat');
    }
    await onSendMessage(trimmed);
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#050507] text-[#F4F4F5]">
      {statusBanner && (
        <div className="pointer-events-none fixed inset-x-4 top-[calc(var(--safe-top)+44px)] z-50 flex justify-center">
          <div className="rounded-xl border border-white/15 bg-[#121216] px-4 py-2 text-center text-xs font-medium text-[#F4F4F5]">
            {statusBanner}
          </div>
        </div>
      )}

      {activeScreen === 'onboarding' && (
        <OnboardingView
          models={models}
          device={device}
          executionMode={executionMode}
          remoteConfig={remoteConfig}
          remoteConfigsByProvider={remoteConfigsByProvider}
          remoteModels={remoteModels}
          activeWorkspaceName={activeWorkspace?.name ?? 'Personal'}
          onSetExecutionMode={(mode) => {
            void onSetExecutionMode(mode);
          }}
          onSaveRemoteConfig={(cfg) => {
            void onSaveRemoteConfig(cfg);
          }}
          onFetchRemoteModels={(url, key, pid) => {
            void onFetchRemoteModels(url, key, pid);
          }}
          onDownloadModel={(id) => {
            void onDownloadModel(id);
          }}
          onLoadModel={(id) => {
            void onLoadModel(id);
          }}
          onCreateWorkspace={(name) => {
            void onCreateWorkspace(name);
          }}
          onComplete={() => {
            void onCompleteOnboarding();
          }}
          onHaptic={(kind) => {
            void onHaptic(kind);
          }}
        />
      )}

      {activeScreen === 'home' && (
        <HomeCanvas
          models={models}
          executionMode={executionMode}
          remoteConfig={remoteConfig}
          activeModelId={activeModelId}
          loadingModelId={loadingModelId}
          activeWorkspaceName={activeWorkspace?.name ?? 'Personal'}
          documents={documents}
          isIndexingDocument={isIndexingDocument}
          isGenerating={isGenerating}
          pendingImage={pendingImage}
          reducedMotion={device.reducedMotion}
          onOpenHistory={() => setHistoryOpen(true)}
          onNewChat={() => {
            void onNewConversation();
            void onNavigate('home');
          }}
          onNavigate={(screen) => {
            void onNavigate(screen);
          }}
          onAttachDocument={() => {
            void onAttachDocument();
          }}
          onPickImage={() => {
            void onPickImage();
          }}
          onClearPendingImage={() => {
            void onClearPendingImage();
          }}
          onDictate={handleDictate}
          onSelectModel={(modelKey) => {
            void switchToModel(modelKey);
          }}
          onSendPrompt={(text, modelKey) => {
            void handlePromptDispatch(text, modelKey);
          }}
          onHaptic={(kind) => {
            void onHaptic(kind);
          }}
        />
      )}

      {activeScreen === 'orb' && (
        <OrbFocusView
          activeModelName={
            executionMode === 'remote'
              ? `${remotePreset.shortName} · ${remoteConfig.modelName || 'Unset'}`
              : activeModel?.name ?? null
          }
          isGenerating={isGenerating}
          streamingText={streamingText}
          lastAssistantText={lastAssistant}
          lastUserText={lastUser}
          reducedMotion={device.reducedMotion}
          onStop={() => {
            void onStopGeneration();
          }}
          onNavigate={(screen) => {
            void onNavigate(screen);
          }}
          onHaptic={(kind) => {
            void onHaptic(kind);
          }}
        />
      )}

      {activeScreen === 'chat' && (
        <ChatThreadView
          messages={messages}
          models={models}
          executionMode={executionMode}
          remoteConfig={remoteConfig}
          activeModelId={activeModelId}
          activeWorkspaceName={activeWorkspace?.name ?? 'Personal'}
          workspaceChatMode={activeWorkspace?.chat_mode ?? 'chat'}
          documents={documents}
          isIndexingDocument={isIndexingDocument}
          ragEnabled={ragEnabled}
          isGenerating={isGenerating}
          streamingText={streamingText}
          streamingThinking={streamingThinking}
          pendingImage={pendingImage}
          chatError={chatError}
          reducedMotion={device.reducedMotion}
          onNavigate={(screen) => {
            void onNavigate(screen);
          }}
          onOpenHistory={() => setHistoryOpen(true)}
          onNewChat={() => {
            void onNewConversation();
            void onNavigate('home');
          }}
          onAttachDocument={() => {
            void onAttachDocument();
          }}
          onPickImage={() => {
            void onPickImage();
          }}
          onClearPendingImage={() => {
            void onClearPendingImage();
          }}
          onDictate={handleDictate}
          onExportConversation={(fmt) => {
            void onExportConversation(fmt);
          }}
          onToggleRag={(enabled) => {
            void onToggleRag(enabled);
          }}
          onSelectModel={(modelKey) => {
            void switchToModel(modelKey);
          }}
          onSendPrompt={(text, modelKey) => {
            void handlePromptDispatch(text, modelKey);
          }}
          onEditMessageAndResend={(msgId, newContent) => {
            void onEditMessageAndResend(msgId, newContent);
          }}
          onDeleteMessage={(msgId) => {
            void onDeleteMessage(msgId);
          }}
          onRegenerateLast={() => {
            void onRegenerateLast();
          }}
          onDismissError={() => {
            void onDismissError();
          }}
          onStop={() => {
            void onStopGeneration();
          }}
          onHaptic={(kind) => {
            void onHaptic(kind);
          }}
        />
      )}

      {activeScreen === 'models' && (
        <ModelHubView
          models={models}
          device={device}
          executionMode={executionMode}
          remoteConfig={remoteConfig}
          remoteConfigsByProvider={remoteConfigsByProvider}
          remoteModels={remoteModels}
          activeModelId={activeModelId}
          onNavigate={(screen) => {
            void onNavigate(screen);
          }}
          onSetExecutionMode={(mode) => {
            void onSetExecutionMode(mode);
          }}
          onSaveRemoteConfig={(cfg) => {
            void onSaveRemoteConfig(cfg);
          }}
          onFetchRemoteModels={(url, key, pid) => {
            void onFetchRemoteModels(url, key, pid);
          }}
          onDownload={(id) => {
            void onDownloadModel(id);
          }}
          onPauseDownload={(id) => {
            void onPauseDownload(id);
          }}
          onResumeDownload={(id) => {
            void onResumeDownload(id);
          }}
          onCancelDownload={(id) => {
            void onCancelDownload(id);
          }}
          onLoad={(id) => {
            void onLoadModel(id);
          }}
          onUnload={() => {
            void onUnloadModel();
          }}
          onDelete={(id) => {
            void onDeleteModel(id);
          }}
          onImportCustomModel={(url, name) => {
            void onImportCustomModel(url, name);
          }}
          onReopenOnboarding={() => {
            void onReopenOnboarding();
          }}
          onHaptic={(kind) => {
            void onHaptic(kind);
          }}
        />
      )}

      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        documents={documents}
        memories={memories}
        isIndexingDocument={isIndexingDocument}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectWorkspace={(id) => {
          void onSelectWorkspace(id);
        }}
        onCreateWorkspace={(name) => {
          void onCreateWorkspace(name);
        }}
        onUpdateWorkspaceSettings={(wsId, prompt, temperature, ragTopK, extra) => {
          void onUpdateWorkspaceSettings(wsId, prompt, temperature, ragTopK, extra);
        }}
        onAttachDocument={() => {
          void onAttachDocument();
        }}
        onAttachWebUrl={(url) => onAttachWebUrl(url)}
        onAttachNote={(title, content) => onAttachNote(title, content)}
        onToggleDocumentPin={(docId, pinned) => {
          void onToggleDocumentPin(docId, pinned);
        }}
        onGetDocumentChunks={(docId) => onGetDocumentChunks(docId)}
        onDeleteDocument={(docId) => {
          void onDeleteDocument(docId);
        }}
        onAddMemory={(content, scope) => {
          void onAddMemory(content, scope);
        }}
        onDeleteMemory={(memoryId) => {
          void onDeleteMemory(memoryId);
        }}
        onSelect={(id) => {
          void onSelectConversation(id);
          void onNavigate('chat');
        }}
        onNewChat={() => {
          void onNewConversation();
          void onNavigate('chat');
        }}
        onRename={(id, title) => {
          void onRenameConversation(id, title);
        }}
        onDelete={(id) => {
          void onDeleteConversation(id);
        }}
      />
    </div>
  );
}
