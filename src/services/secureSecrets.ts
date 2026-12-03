import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import {
  PROVIDER_PRESETS,
  type RemoteProviderConfig,
  type RemoteProviderId,
} from '@/services/remoteProvider';

const KEY_PREFIX = 'infinity_api_key_';
const webMemorySecrets = new Map<string, string>();

function keyForProvider(providerId: RemoteProviderId): string {
  return `${KEY_PREFIX}${providerId}`;
}

export async function getProviderApiKey(providerId: RemoteProviderId): Promise<string> {
  const storageKey = keyForProvider(providerId);
  if (Platform.OS === 'web') {
    return webMemorySecrets.get(storageKey) ?? '';
  }
  try {
    return (await SecureStore.getItemAsync(storageKey)) ?? '';
  } catch {
    return '';
  }
}

export async function setProviderApiKey(
  providerId: RemoteProviderId,
  apiKey: string
): Promise<void> {
  const storageKey = keyForProvider(providerId);
  const trimmed = apiKey.trim();
  if (Platform.OS === 'web') {
    if (trimmed) webMemorySecrets.set(storageKey, trimmed);
    else webMemorySecrets.delete(storageKey);
    return;
  }
  if (!trimmed) {
    await deleteProviderApiKey(providerId);
    return;
  }
  await SecureStore.setItemAsync(storageKey, trimmed);
}

export async function deleteProviderApiKey(providerId: RemoteProviderId): Promise<void> {
  const storageKey = keyForProvider(providerId);
  if (Platform.OS === 'web') {
    webMemorySecrets.delete(storageKey);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(storageKey);
  } catch {
    // Ignore missing entry errors
  }
}

export function stripApiKeyFromConfig(config: RemoteProviderConfig): RemoteProviderConfig {
  return {
    ...config,
    apiKey: '',
  };
}

export function stripApiKeysFromMap(
  map: Partial<Record<RemoteProviderId, RemoteProviderConfig>>
): Partial<Record<RemoteProviderId, RemoteProviderConfig>> {
  const sanitized: Partial<Record<RemoteProviderId, RemoteProviderConfig>> = {};
  for (const [key, value] of Object.entries(map) as [
    RemoteProviderId,
    RemoteProviderConfig | undefined,
  ][]) {
    if (value) {
      sanitized[key] = stripApiKeyFromConfig(value);
    }
  }
  return sanitized;
}

/**
 * Migrates any legacy plaintext API keys found in SQLite settings JSON into
 * hardware-backed SecureStore, returning sanitized configs for SQLite persistence
 * alongside hydrated in-memory configs.
 */
export async function hydrateAndMigrateRemoteSecrets(
  activeConfig: RemoteProviderConfig | null,
  configsMap: Partial<Record<RemoteProviderId, RemoteProviderConfig>>
): Promise<{
  activeConfig: RemoteProviderConfig | null;
  configsMap: Partial<Record<RemoteProviderId, RemoteProviderConfig>>;
  migratedLegacySecrets: boolean;
}> {
  let migratedLegacySecrets = false;
  const nextMap: Partial<Record<RemoteProviderId, RemoteProviderConfig>> = { ...configsMap };

  if (activeConfig?.providerId && !nextMap[activeConfig.providerId]) {
    nextMap[activeConfig.providerId] = activeConfig;
  }

  for (const [pid, cfg] of Object.entries(nextMap) as [
    RemoteProviderId,
    RemoteProviderConfig | undefined,
  ][]) {
    if (!cfg) continue;
    const legacyKey = cfg.apiKey?.trim() ?? '';
    if (legacyKey) {
      await setProviderApiKey(pid, legacyKey);
      migratedLegacySecrets = true;
    }
    const storedKey = legacyKey || (await getProviderApiKey(pid));
    nextMap[pid] = {
      ...cfg,
      providerId: pid,
      apiKey: storedKey,
    };
  }

  let nextActive = activeConfig;
  if (activeConfig) {
    const pid = activeConfig.providerId ?? 'ollama';
    const legacyActiveKey = activeConfig.apiKey?.trim() ?? '';
    if (legacyActiveKey) {
      await setProviderApiKey(pid, legacyActiveKey);
      migratedLegacySecrets = true;
    }
    const resolvedKey =
      nextMap[pid]?.apiKey || legacyActiveKey || (await getProviderApiKey(pid));
    nextActive = {
      ...activeConfig,
      providerId: pid,
      apiKey: resolvedKey,
    };
  }

  return {
    activeConfig: nextActive,
    configsMap: nextMap,
    migratedLegacySecrets,
  };
}

export async function clearAllProviderApiKeys(): Promise<void> {
  const remoteIds = PROVIDER_PRESETS.filter((p) => p.id !== 'local').map(
    (p) => p.id as RemoteProviderId
  );
  await Promise.all(remoteIds.map((pid) => deleteProviderApiKey(pid)));
}
