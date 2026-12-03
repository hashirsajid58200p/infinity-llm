import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import {
  addMemoryRecord,
  addMessage,
  createConversation,
  createWorkspace,
  DEFAULT_WORKSPACE_ID,
  initDatabase,
  listConversations,
  listMemories,
  listMessages,
  listWorkspaces,
  saveAiOutputReport,
  wipeAllWorkspaceData,
} from '@/db/database';
import { clearAllProviderApiKeys, getProviderApiKey, setProviderApiKey } from '@/services/secureSecrets';

describe('Stage 8 Play Store Compliance: Full Local Data Wipe & Keystore Purge', () => {
  const originalOs = Platform.OS;

  beforeAll(async () => {
    (Platform as { OS: string }).OS = 'web';
    await initDatabase();
  });

  afterAll(() => {
    (Platform as { OS: string }).OS = originalOs;
  });

  it('wipes all chats, custom workspaces, memories, reports, and Keystore API keys while preserving clean default workspace', async () => {
    const ws = await createWorkspace('Client Secrets');
    const conv = await createConversation('Confidential', 'gpt-4o', ws.id);
    const msg = await addMessage(conv.id, 'assistant', 'Draft response', 'gpt-4o', 20);
    await saveAiOutputReport(msg.id, conv.id, 'Inaccurate', msg.content);
    await addMemoryRecord('Secret fact', 'workspace', ws.id);

    (Platform as { OS: string }).OS = 'android';
    await setProviderApiKey('openai', 'sk-test-secret-1234');
    expect(await getProviderApiKey('openai')).toBe('sk-test-secret-1234');

    await clearAllProviderApiKeys();
    expect(await getProviderApiKey('openai')).toBe('');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('infinity_api_key_openai');

    (Platform as { OS: string }).OS = 'web';
    await wipeAllWorkspaceData();

    const workspaces = await listWorkspaces();
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].id).toBe(DEFAULT_WORKSPACE_ID);
    expect(await listConversations(ws.id)).toHaveLength(0);
    expect(await listMessages(conv.id)).toHaveLength(0);
    expect(await listMemories(ws.id)).toHaveLength(0);
  });
});
