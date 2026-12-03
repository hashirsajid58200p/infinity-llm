import { Platform } from 'react-native';

import {
  addMemoryRecord,
  addMessage,
  createConversation,
  createWorkspace,
  DEFAULT_WORKSPACE_ID,
  deleteWorkspace,
  forkConversationFromMessage,
  initDatabase,
  listConversations,
  listMemories,
  listMessages,
  listPromptHistory,
  listSlashPresets,
  listWorkspaces,
  renameWorkspace,
  saveAiOutputReport,
  setMessageFeedback,
  toggleMemoryScope,
  toggleMessageBookmark,
  updateMemoryRecord,
  updateWorkspaceSettings,
  upsertPromptVariable,
  upsertSlashPreset,
} from '@/db/database';
import {
  buildMemoryExtractionPrompt,
  parseExtractedMemories,
} from '@/services/memoryService';
import { expandSystemPromptVariables } from '@/services/promptVariables';
import {
  expandSlashPresets,
  parseSlashCommand,
  type SlashPresetRecord,
} from '@/services/slashCommands';

describe('Stage 2 Features: Workspaces, Prompts, Slash Presets, Fork & Memory', () => {
  const originalOs = Platform.OS;

  beforeAll(async () => {
    (Platform as { OS: string }).OS = 'web';
    await initDatabase();
  });

  afterAll(() => {
    (Platform as { OS: string }).OS = originalOs;
  });

  it('expands built-in and custom system prompt variables while preserving JSON braces', () => {
    const fixedDate = new Date(2026, 10, 30, 14, 5, 0);
    const template =
      'Workspace: {workspace.name} | Date: {date} | Time: {time_24} | Role: {role} | JSON: {"ok":true}';

    const expanded = expandSystemPromptVariables(
      template,
      {
        workspaceName: 'Research',
        modelName: 'qwen-2.5',
        docsCount: 3,
        inferenceTier: 'Standard',
      },
      [{ key: 'role', value: 'Staff Engineer', updated_at: 1 }],
      fixedDate
    );

    expect(expanded).toContain('Workspace: Research');
    expect(expanded).toContain('Date: 2026-11-30');
    expect(expanded).toContain('Time: 14:05');
    expect(expanded).toContain('Role: Staff Engineer');
    expect(expanded).toContain('JSON: {"ok":true}');
  });

  it('supports /reset alias and word-boundary custom slash preset expansion', () => {
    expect(parseSlashCommand('/reset')).toEqual({ type: 'clear' });

    const presets: SlashPresetRecord[] = [
      {
        id: 'p1',
        command: '/eli5',
        prompt: 'Explain simply:',
        description: 'Simple',
        created_at: 1,
      },
      {
        id: 'p2',
        command: '/bullets',
        prompt: 'Use bullets.',
        description: 'Bullets',
        created_at: 1,
      },
    ];

    const composed = expandSlashPresets('/eli5 /bullets how does RAG work?', presets);
    expect(composed.matchedCommands).toEqual(['/eli5', '/bullets']);
    expect(composed.expandedText).toBe('Explain simply: Use bullets. how does RAG work?');

    const nonBoundary = expandSlashPresets('/eli5-extra question', presets);
    expect(nonBoundary.matchedCommands).toEqual([]);
    expect(nonBoundary.expandedText).toBe('/eli5-extra question');
  });

  it('seeds starter slash presets and blocks overwriting reserved built-in commands', async () => {
    const seeded = await listSlashPresets();
    expect(seeded.some((p) => p.command === '/eli5')).toBe(true);

    await expect(
      upsertSlashPreset({ command: '/clear', prompt: 'override' })
    ).rejects.toThrow(/built-in/i);

    const custom = await upsertSlashPreset({
      command: 'tldr',
      prompt: 'Give a 2-sentence TL;DR:',
    });
    expect(custom.command).toBe('/tldr');
  });

  it('renames workspaces, snapshots prompt history, and guards last workspace deletion', async () => {
    const ws = await createWorkspace('Temp Lab', 'Initial prompt');
    await renameWorkspace(ws.id, 'Renamed Lab');
    const allBefore = await listWorkspaces();
    expect(allBefore.find((w) => w.id === ws.id)?.name).toBe('Renamed Lab');

    await updateWorkspaceSettings(ws.id, 'Updated prompt v2', 0.6, 5, {
      chatMode: 'query',
      queryRefusalResponse: 'Strict refusal',
    });
    const history = await listPromptHistory(ws.id);
    expect(history).toHaveLength(1);
    expect(history[0].prompt).toBe('Initial prompt');

    await deleteWorkspace(ws.id);
    const remaining = await listWorkspaces();
    expect(remaining.some((w) => w.id === ws.id)).toBe(false);

    if (remaining.length === 1) {
      await expect(deleteWorkspace(DEFAULT_WORKSPACE_ID)).rejects.toThrow(/last remaining/i);
    }
  });

  it('forks threads cleanly up to target message and tracks bookmarks/feedback/reports', async () => {
    const conv = await createConversation('Main Thread', null, DEFAULT_WORKSPACE_ID);
    const m1 = await addMessage(conv.id, 'user', 'Question 1');
    const m2 = await addMessage(conv.id, 'assistant', 'Answer 1', 'local', 15, [
      {
        documentId: 'd1',
        filename: 'notes.md',
        chunkIndex: 0,
        score: 0.9,
        excerpt: 'Excerpt 1',
      },
    ]);
    await addMessage(conv.id, 'user', 'Question 2 (later)');

    await toggleMessageBookmark(m2.id, true);
    await setMessageFeedback(m2.id, 'up');
    const report = await saveAiOutputReport(m2.id, conv.id, 'Inaccurate', m2.content);
    expect(report.reason).toBe('Inaccurate');

    const forked = await forkConversationFromMessage(conv.id, m2.id);
    const forkedMsgs = await listMessages(forked.id);
    expect(forkedMsgs).toHaveLength(2);
    expect(forkedMsgs[0].content).toBe(m1.content);
    expect(forkedMsgs[1].content).toBe('Answer 1');
    expect(forkedMsgs[1].citations).toHaveLength(1);

    const convs = await listConversations(DEFAULT_WORKSPACE_ID);
    expect(convs.some((c) => c.id === forked.id)).toBe(true);
  });

  it('supports memory editing, scope promotion, and deduplicated LLM memory extraction parsing', async () => {
    const mem = await addMemoryRecord('Uses Expo SDK 58', 'workspace', DEFAULT_WORKSPACE_ID);
    await updateMemoryRecord(mem.id, 'Uses Expo SDK 58 on Android');
    await toggleMemoryScope(mem.id, 'global', DEFAULT_WORKSPACE_ID);

    const listed = await listMemories(DEFAULT_WORKSPACE_ID);
    const updated = listed.find((m) => m.id === mem.id);
    expect(updated?.content).toBe('Uses Expo SDK 58 on Android');
    expect(updated?.scope).toBe('global');
    expect(updated?.workspace_id).toBeNull();

    const promptMsgs = buildMemoryExtractionPrompt(
      [{ role: 'user', content: 'I prefer TypeScript and dark themes.' }],
      listed
    );
    expect(promptMsgs[1].content).toContain('Uses Expo SDK 58 on Android');

    const parsed = parseExtractedMemories(
      `<think>thinking</think>\n\`\`\`json\n[{"content":"Uses Expo SDK 58 on Android","scope":"global"},{"content":"Prefers TypeScript","scope":"global"}]\n\`\`\``,
      listed
    );
    expect(parsed).toEqual([{ content: 'Prefers TypeScript', scope: 'global' }]);

    const savedVar = await upsertPromptVariable('{custom_tag}', 'Alpha');
    expect(savedVar.key).toBe('custom_tag');
  });
});
