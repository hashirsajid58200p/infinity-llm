import { getProviderPreset, type ExecutionMode, type RemoteProviderConfig, type RemoteProviderId } from '@/services/remoteProvider';

export type QueryIntent = 'vision' | 'coding' | 'reasoning' | 'general';

export interface WorkspaceProviderOverride {
  executionMode?: ExecutionMode;
  providerId?: RemoteProviderId;
  modelName?: string;
  localModelId?: string;
}

export interface RouteDecision {
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  localModelId: string | null;
  routedNote: string | null;
  intent: QueryIntent;
}

const VISION_CLOUD_PRIORITY: RemoteProviderId[] = ['gemini', 'openai', 'anthropic', 'openrouter', 'xai'];

export function classifyQueryIntent(query: string, hasImage: boolean): QueryIntent {
  if (hasImage) return 'vision';
  const lower = query.toLowerCase();
  if (
    /```|function\s+|class\s+|import\s+|SELECT\s+|typescript|python|refactor|debug|stack trace/.test(
      query
    )
  ) {
    return 'coding';
  }
  if (
    lower.includes('analyze') ||
    lower.includes('compare') ||
    lower.includes('proof') ||
    lower.includes('step by step') ||
    lower.includes('architecture')
  ) {
    return 'reasoning';
  }
  return 'general';
}

export function parseWorkspaceProviderOverride(
  rawJson: string | null | undefined
): WorkspaceProviderOverride | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as WorkspaceProviderOverride;
    if (parsed && typeof parsed === 'object') return parsed;
    return null;
  } catch {
    return null;
  }
}

function findConfiguredVisionRemote(
  remoteConfig: RemoteProviderConfig,
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>
): RemoteProviderConfig | null {
  const candidates: RemoteProviderConfig[] = [];
  if (remoteConfig.providerId && remoteConfig.modelName) {
    candidates.push(remoteConfig);
  }
  for (const id of VISION_CLOUD_PRIORITY) {
    const saved = remoteConfigsByProvider[id];
    if (saved) candidates.push(saved);
  }

  for (const cand of candidates) {
    const id = cand.providerId;
    if (!id) continue;
    const preset = getProviderPreset(id);
    if (!preset.requiresApiKey || cand.apiKey?.trim()) {
      const model = cand.modelName?.trim() || preset.suggestedModels[0] || '';
      if (model && VISION_CLOUD_PRIORITY.includes(id)) {
        return {
          ...cand,
          providerId: id,
          modelName: model,
          baseUrl: cand.baseUrl?.trim() || preset.defaultBaseUrl,
        };
      }
    }
  }
  return null;
}

/**
 * Smart Auto-Router: resolves workspace overrides and automatically routes
 * Vision/complex turns when local models lack capability and a compatible
 * cloud provider is configured.
 */
export function resolveRoutedTarget(params: {
  query: string;
  hasImage: boolean;
  executionMode: ExecutionMode;
  remoteConfig: RemoteProviderConfig;
  remoteConfigsByProvider: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  loadedModelId: string | null;
  localSupportsVision: boolean;
  autoRoutingEnabled: boolean;
  workspaceOverrideJson?: string | null;
}): RouteDecision {
  const intent = classifyQueryIntent(params.query, params.hasImage);
  const override = parseWorkspaceProviderOverride(params.workspaceOverrideJson);

  // 1. Respect explicit per-workspace provider override if valid
  if (override?.executionMode === 'remote' && override.providerId) {
    const preset = getProviderPreset(override.providerId);
    const saved = params.remoteConfigsByProvider[override.providerId] ?? params.remoteConfig;
    const merged: RemoteProviderConfig = {
      ...saved,
      providerId: override.providerId,
      label: preset.name,
      baseUrl: saved.baseUrl?.trim() || preset.defaultBaseUrl,
      modelName: override.modelName?.trim() || saved.modelName || preset.suggestedModels[0] || '',
    };
    if (!preset.requiresApiKey || merged.apiKey?.trim()) {
      return {
        executionMode: 'remote',
        remoteConfig: merged,
        localModelId: params.loadedModelId,
        routedNote: `Workspace -> ${preset.shortName}`,
        intent,
      };
    }
  }

  if (override?.executionMode === 'local' && params.loadedModelId) {
    return {
      executionMode: 'local',
      remoteConfig: params.remoteConfig,
      localModelId: params.loadedModelId,
      routedNote: null,
      intent,
    };
  }

  // 2. Smart Auto-Routing for Vision when current local engine lacks mmproj
  if (
    params.autoRoutingEnabled &&
    params.hasImage &&
    params.executionMode === 'local' &&
    !params.localSupportsVision
  ) {
    const visionRemote = findConfiguredVisionRemote(
      params.remoteConfig,
      params.remoteConfigsByProvider
    );
    if (visionRemote && visionRemote.providerId) {
      const preset = getProviderPreset(visionRemote.providerId);
      return {
        executionMode: 'remote',
        remoteConfig: visionRemote,
        localModelId: params.loadedModelId,
        routedNote: `Auto -> ${preset.shortName} (Vision)`,
        intent,
      };
    }
  }

  return {
    executionMode: params.executionMode,
    remoteConfig: params.remoteConfig,
    localModelId: params.loadedModelId,
    routedNote: null,
    intent,
  };
}
