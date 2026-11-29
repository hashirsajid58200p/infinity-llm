import { formatMemoriesForPrompt, type MemoryItem } from '@/services/memoryService';
import { parseSlashCommand } from '@/services/slashCommands';
import {
  formatConversationAsJson,
  formatConversationAsMarkdown,
} from '@/services/exportService';
import type { ConversationRecord, MessageRecord } from '@/db/database';

describe('Phase 4: Memories, Slash Commands & Export', () => {
  it('formats global and workspace memories cleanly for system prompts', () => {
    const memories: MemoryItem[] = [
      { id: '1', scope: 'global', workspace_id: null, content: 'Prefers concise Roman Urdu explanations', created_at: 1 },
      { id: '2', scope: 'workspace', workspace_id: 'ws_1', content: 'Building offline Expo mobile app', created_at: 2 },
    ];
    const prompt = formatMemoriesForPrompt(memories);
    expect(prompt).toContain('Global user facts:');
    expect(prompt).toContain('Prefers concise Roman Urdu explanations');
    expect(prompt).toContain('Workspace context memories:');
    expect(formatMemoriesForPrompt([])).toBe('');
  });

  it('parses slash commands accurately', () => {
    expect(parseSlashCommand('/new')).toEqual({ type: 'new' });
    expect(parseSlashCommand('/clear')).toEqual({ type: 'clear' });
    expect(parseSlashCommand('/export')).toEqual({ type: 'export' });
    expect(parseSlashCommand('/stats')).toEqual({ type: 'stats' });
    expect(parseSlashCommand('/summarize')).toEqual({ type: 'summarize' });
    expect(parseSlashCommand('/rag off')).toEqual({ type: 'rag', enabled: false });
    expect(parseSlashCommand('/rag on')).toEqual({ type: 'rag', enabled: true });
    expect(parseSlashCommand('/remember I use React Native')).toEqual({
      type: 'remember',
      content: 'I use React Native',
    });
    expect(parseSlashCommand('hello world')).toEqual({ type: 'none' });
  });

  it('formats threads as Markdown and JSON with citations and tok/s', () => {
    const conv: ConversationRecord = {
      id: 'c1',
      workspace_id: 'ws_default',
      title: 'Offline Architecture',
      model_id: 'smollm2-1.7b-q4',
      created_at: 1000,
      updated_at: 2000,
    };
    const msgs: MessageRecord[] = [
      {
        id: 'm1',
        conversation_id: 'c1',
        role: 'user',
        content: 'How does RAG work?',
        model_id: 'smollm2-1.7b-q4',
        tokens_per_sec: null,
        created_at: 1001,
      },
      {
        id: 'm2',
        conversation_id: 'c1',
        role: 'assistant',
        content: 'Chunks are indexed in SQLite [1].',
        model_id: 'smollm2-1.7b-q4',
        tokens_per_sec: 14.2,
        citations: [
          {
            documentId: 'd1',
            filename: 'spec.md',
            chunkIndex: 0,
            score: 0.91,
            excerpt: 'Chunks live in SQLite.',
          },
        ],
        created_at: 1002,
      },
    ];

    const md = formatConversationAsMarkdown(conv, msgs, 'Personal');
    expect(md).toContain('# Offline Architecture');
    expect(md).toContain('**Workspace:** Personal');
    expect(md).toContain('[1] spec.md (chunk 1)');
    expect(md).toContain('14.2 tok/s');

    const json = JSON.parse(formatConversationAsJson(conv, msgs, 'Personal'));
    expect(json.messages).toHaveLength(2);
    expect(json.workspace).toBe('Personal');
  });
});
