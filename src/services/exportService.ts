import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { ConversationRecord, MessageRecord } from '@/db/database';

export function formatConversationAsMarkdown(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string
): string {
  const title = conversation?.title ?? 'Infinity LLM Chat';
  const exportedAt = new Date().toISOString();

  const header = [
    `# ${title}`,
    '',
    `- **Workspace:** ${workspaceName}`,
    `- **Exported:** ${exportedAt}`,
    `- **Messages:** ${messages.length}`,
    '',
    '---',
    '',
  ].join('\n');

  const body = messages
    .map((m) => {
      const roleHeader = m.role === 'user' ? '### User' : '### Infinity LLM';
      const speed =
        m.role === 'assistant' && m.tokens_per_sec
          ? `\n\n_Local inference: ${m.tokens_per_sec.toFixed(1)} tok/s_`
          : '';
      const sources =
        m.citations && m.citations.length > 0
          ? '\n\n**Sources:** ' +
            m.citations.map((c, idx) => `[${idx + 1}] ${c.filename} (chunk ${c.chunkIndex + 1})`).join(', ')
          : '';
      return `${roleHeader}\n\n${m.content}${sources}${speed}`;
    })
    .join('\n\n---\n\n');

  return `${header}${body}\n`;
}

export function formatConversationAsJson(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string
): string {
  return JSON.stringify(
    {
      workspace: workspaceName,
      conversation,
      exportedAt: new Date().toISOString(),
      messages,
    },
    null,
    2
  );
}

export async function exportConversationMarkdown(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string
): Promise<string> {
  const markdown = formatConversationAsMarkdown(conversation, messages, workspaceName);
  const safeSlug = (conversation?.title ?? 'infinity-llm-chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const filename = `${safeSlug || 'infinity-llm-chat'}.md`;

  if (Platform.OS === 'web') {
    throw new Error('Native file sharing is available on Android and iOS builds.');
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create({ intermediates: true, overwrite: true });
  await file.write(markdown);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(`Exported to ${file.uri}, but native sharing is unavailable.`);
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/markdown',
    dialogTitle: 'Export Local AI Thread',
  });

  return file.uri;
}
