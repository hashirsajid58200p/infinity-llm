import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { ConversationRecord, MessageRecord } from '@/db/database';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
          ? `\n\n_Inference: ${m.tokens_per_sec.toFixed(1)} tok/s_`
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

export function formatConversationAsHtml(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string
): string {
  const title = escapeHtml(conversation?.title ?? 'Infinity LLM Chat');
  const workspace = escapeHtml(workspaceName);
  const exportedAt = new Date().toISOString();

  const messageBlocks = messages
    .map((m) => {
      const isUser = m.role === 'user';
      const roleLabel = isUser ? 'You' : escapeHtml(m.model_id || 'Infinity LLM');
      const formattedBody = escapeHtml(m.content).replace(/\n/g, '<br/>');
      const speed =
        !isUser && m.tokens_per_sec
          ? `<span class="meta">${m.tokens_per_sec.toFixed(1)} tok/s</span>`
          : '';
      const citations =
        m.citations && m.citations.length > 0
          ? `<div class="sources">Sources: ${m.citations
              .map((c, idx) => `[${idx + 1}] ${escapeHtml(c.filename)}`)
              .join(' · ')}</div>`
          : '';
      return `<article class="turn ${isUser ? 'user' : 'assistant'}">
        <header><strong>${roleLabel}</strong>${speed}</header>
        <div class="body">${formattedBody}</div>
        ${citations}
      </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px 24px; background: #050507; color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; }
  main { max-width: 720px; margin: 0 auto; }
  .doc-header { border-bottom: 1px solid #27272a; padding-bottom: 16px; margin-bottom: 24px; }
  .doc-header h1 { margin: 0 0 6px; font-size: 22px; font-weight: 600; color: #f4f4f5; }
  .doc-sub { font-size: 12px; color: #a1a1aa; }
  .turn { border: 1px solid #27272a; border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; background: #0d0d10; }
  .turn.user { background: #141418; border-color: #3f3f46; }
  .turn header { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #d4d4d8; margin-bottom: 8px; }
  .meta { color: #71717a; font-variant-numeric: tabular-nums; }
  .body { font-size: 14px; color: #f4f4f5; word-break: break-word; }
  .sources { margin-top: 10px; padding-top: 8px; border-top: 1px solid #1e1e24; font-size: 11px; color: #a1a1aa; }
  @media print {
    body { background: #ffffff; color: #111827; padding: 16px; }
    .doc-header { border-color: #e5e7eb; }
    .doc-header h1 { color: #111827; }
    .doc-sub, .meta, .sources { color: #4b5563; }
    .turn { background: #f9fafb; border-color: #d1d5db; break-inside: avoid; }
    .turn.user { background: #f3f4f6; }
    .turn header, .body { color: #111827; }
  }
</style>
</head>
<body>
  <main>
    <div class="doc-header">
      <h1>${title}</h1>
      <div class="doc-sub">Workspace: ${workspace} &middot; ${messages.length} messages &middot; ${exportedAt}</div>
    </div>
    ${messageBlocks}
  </main>
</body>
</html>`;
}

export type ExportFormat = 'md' | 'json' | 'html' | 'pdf';

export async function exportConversationFile(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string,
  format: ExportFormat = 'md'
): Promise<string> {
  const safeSlug = (conversation?.title ?? 'infinity-llm-chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const slug = safeSlug || 'infinity-llm-chat';

  if (Platform.OS === 'web') {
    throw new Error('Native file sharing is available on Android and iOS builds.');
  }

  if (format === 'pdf') {
    const html = formatConversationAsHtml(conversation, messages, workspaceName);
    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      throw new Error(`Exported PDF to ${uri}, but native sharing is unavailable.`);
    }
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Export Infinity LLM PDF',
    });
    return uri;
  }

  const payload =
    format === 'json'
      ? formatConversationAsJson(conversation, messages, workspaceName)
      : format === 'html'
        ? formatConversationAsHtml(conversation, messages, workspaceName)
        : formatConversationAsMarkdown(conversation, messages, workspaceName);
  const ext = format;
  const filename = `${slug}.${ext}`;

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create({ intermediates: true, overwrite: true });
  await file.write(payload);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(`Exported to ${file.uri}, but native sharing is unavailable.`);
  }

  const mimeType =
    format === 'json'
      ? 'application/json'
      : format === 'html'
        ? 'text/html'
        : 'text/markdown';
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: 'Export Infinity LLM Thread',
  });

  return file.uri;
}

export async function exportConversationMarkdown(
  conversation: ConversationRecord | null,
  messages: MessageRecord[],
  workspaceName: string
): Promise<string> {
  return exportConversationFile(conversation, messages, workspaceName, 'md');
}
