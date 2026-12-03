import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import type { LocalModelSpec } from '@/constants/models';
import { DEFAULT_QUERY_REFUSAL_RESPONSE, DEFAULT_SYSTEM_PROMPT } from '@/constants/prompts';
import type { MemoryItem, MemoryScope } from '@/services/memoryService';
import {
  normalizePromptVariableKey,
  type PromptHistoryRecord,
  type PromptVariableRecord,
} from '@/services/promptVariables';
import type { RagCitation, StoredChunkRow } from '@/services/rag/vectorSearch';
import {
  DEFAULT_SLASH_PRESETS,
  normalizeSlashCommandName,
  RESERVED_SLASH_COMMANDS,
  type SlashPresetRecord,
} from '@/services/slashCommands';

export type MessageRole = 'system' | 'user' | 'assistant';

export type WorkspaceChatMode = 'chat' | 'query';
export type DocumentSourceType = 'file' | 'url' | 'note';
export type MessageFeedback = 'up' | 'down' | null;

export { DEFAULT_QUERY_REFUSAL_RESPONSE };

export interface WorkspaceRecord {
  id: string;
  name: string;
  system_prompt: string;
  temperature: number;
  rag_top_k: number;
  chat_mode: WorkspaceChatMode;
  similarity_threshold: number;
  history_window: number;
  query_refusal_response?: string | null;
  suggested_prompts_json?: string | null;
  provider_override_json?: string | null;
  created_at: number;
  updated_at: number;
}

export interface ConversationRecord {
  id: string;
  workspace_id: string;
  title: string;
  model_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  model_id: string | null;
  tokens_per_sec: number | null;
  duration_ms?: number | null;
  image_uri?: string | null;
  image_data_url?: string | null;
  citations?: RagCitation[];
  is_bookmarked?: number;
  feedback?: MessageFeedback;
  is_truncated?: number;
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  routed_note?: string | null;
  created_at: number;
}

export interface AiOutputReportRecord {
  id: string;
  message_id: string;
  conversation_id: string;
  reason: string;
  excerpt: string;
  created_at: number;
}

export interface DocumentRecord {
  id: string;
  workspace_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  chunk_count: number;
  embedding_mode: 'dense' | 'lexical';
  is_pinned: number;
  source_type: DocumentSourceType;
  created_at: number;
}

export const DEFAULT_WORKSPACE_ID = 'ws_default';
export { DEFAULT_SYSTEM_PROMPT };

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

// Simple in-memory fallback so web previews work without OPFS/WASM setup.
const memoryStore = {
  workspaces: [] as WorkspaceRecord[],
  conversations: [] as ConversationRecord[],
  messages: [] as MessageRecord[],
  documents: [] as DocumentRecord[],
  chunks: [] as (StoredChunkRow & { workspace_id: string })[],
  memories: [] as MemoryItem[],
  promptHistory: [] as PromptHistoryRecord[],
  promptVariables: [] as PromptVariableRecord[],
  slashPresets: [] as SlashPresetRecord[],
  aiReports: [] as AiOutputReportRecord[],
  settings: new Map<string, string>(),
  customModels: [] as LocalModelSpec[],
};

async function ensureColumnExists(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  alterSql: string
): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await db.execAsync(alterSql);
  }
}

async function getDb(): Promise<SQLite.SQLiteDatabase | null> {
  if (Platform.OS === 'web') return null;
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('local_llm.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS workspaces (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          system_prompt TEXT NOT NULL,
          temperature REAL NOT NULL DEFAULT 0.7,
          rag_top_k INTEGER NOT NULL DEFAULT 4,
          chat_mode TEXT NOT NULL DEFAULT 'chat',
          similarity_threshold REAL NOT NULL DEFAULT 0.15,
          history_window INTEGER NOT NULL DEFAULT 12,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS conversations (
          id TEXT PRIMARY KEY NOT NULL,
          workspace_id TEXT NOT NULL DEFAULT 'ws_default',
          title TEXT NOT NULL,
          model_id TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY NOT NULL,
          conversation_id TEXT NOT NULL,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          model_id TEXT,
          tokens_per_sec REAL,
          duration_ms INTEGER,
          image_uri TEXT,
          image_data_url TEXT,
          citations_json TEXT,
          created_at INTEGER NOT NULL,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY NOT NULL,
          workspace_id TEXT NOT NULL,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          chunk_count INTEGER NOT NULL,
          embedding_mode TEXT NOT NULL DEFAULT 'lexical',
          is_pinned INTEGER NOT NULL DEFAULT 1,
          source_type TEXT NOT NULL DEFAULT 'file',
          created_at INTEGER NOT NULL,
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS document_chunks (
          id TEXT PRIMARY KEY NOT NULL,
          document_id TEXT NOT NULL,
          workspace_id TEXT NOT NULL,
          chunk_index INTEGER NOT NULL,
          content TEXT NOT NULL,
          embedding_json TEXT,
          FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS memories (
          id TEXT PRIMARY KEY NOT NULL,
          scope TEXT NOT NULL,
          workspace_id TEXT,
          content TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS custom_models (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          family TEXT NOT NULL,
          quantization TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          ram_required_gb REAL NOT NULL,
          license TEXT NOT NULL,
          description TEXT NOT NULL,
          filename TEXT NOT NULL,
          download_url TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS prompt_history (
          id TEXT PRIMARY KEY NOT NULL,
          workspace_id TEXT NOT NULL,
          prompt TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS prompt_variables (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS slash_presets (
          id TEXT PRIMARY KEY NOT NULL,
          command TEXT NOT NULL UNIQUE,
          prompt TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ai_reports (
          id TEXT PRIMARY KEY NOT NULL,
          message_id TEXT NOT NULL,
          conversation_id TEXT NOT NULL,
          reason TEXT NOT NULL,
          excerpt TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);

      await ensureColumnExists(
        db,
        'conversations',
        'workspace_id',
        "ALTER TABLE conversations ADD COLUMN workspace_id TEXT NOT NULL DEFAULT 'ws_default';"
      );
      await ensureColumnExists(
        db,
        'messages',
        'citations_json',
        'ALTER TABLE messages ADD COLUMN citations_json TEXT;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'duration_ms',
        'ALTER TABLE messages ADD COLUMN duration_ms INTEGER;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'image_uri',
        'ALTER TABLE messages ADD COLUMN image_uri TEXT;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'image_data_url',
        'ALTER TABLE messages ADD COLUMN image_data_url TEXT;'
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'chat_mode',
        "ALTER TABLE workspaces ADD COLUMN chat_mode TEXT NOT NULL DEFAULT 'chat';"
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'similarity_threshold',
        'ALTER TABLE workspaces ADD COLUMN similarity_threshold REAL NOT NULL DEFAULT 0.15;'
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'history_window',
        'ALTER TABLE workspaces ADD COLUMN history_window INTEGER NOT NULL DEFAULT 12;'
      );
      await ensureColumnExists(
        db,
        'documents',
        'is_pinned',
        'ALTER TABLE documents ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 1;'
      );
      await ensureColumnExists(
        db,
        'documents',
        'source_type',
        "ALTER TABLE documents ADD COLUMN source_type TEXT NOT NULL DEFAULT 'file';"
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'query_refusal_response',
        'ALTER TABLE workspaces ADD COLUMN query_refusal_response TEXT;'
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'suggested_prompts_json',
        'ALTER TABLE workspaces ADD COLUMN suggested_prompts_json TEXT;'
      );
      await ensureColumnExists(
        db,
        'workspaces',
        'provider_override_json',
        'ALTER TABLE workspaces ADD COLUMN provider_override_json TEXT;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'is_bookmarked',
        'ALTER TABLE messages ADD COLUMN is_bookmarked INTEGER NOT NULL DEFAULT 0;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'feedback',
        'ALTER TABLE messages ADD COLUMN feedback TEXT;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'is_truncated',
        'ALTER TABLE messages ADD COLUMN is_truncated INTEGER NOT NULL DEFAULT 0;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'prompt_tokens',
        'ALTER TABLE messages ADD COLUMN prompt_tokens INTEGER;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'completion_tokens',
        'ALTER TABLE messages ADD COLUMN completion_tokens INTEGER;'
      );
      await ensureColumnExists(
        db,
        'messages',
        'routed_note',
        'ALTER TABLE messages ADD COLUMN routed_note TEXT;'
      );

      const existingDefault = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM workspaces WHERE id = ?',
        [DEFAULT_WORKSPACE_ID]
      );
      if (!existingDefault) {
        const now = Date.now();
        await db.runAsync(
          'INSERT INTO workspaces (id, name, system_prompt, temperature, rag_top_k, chat_mode, similarity_threshold, history_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [DEFAULT_WORKSPACE_ID, 'Personal', DEFAULT_SYSTEM_PROMPT, 0.7, 4, 'chat', 0.15, 12, now, now]
        );
      } else {
        // Migrate legacy Obsidian default prompt left in existing device SQLite stores
        await db.runAsync(
          `UPDATE workspaces SET system_prompt = ? WHERE system_prompt LIKE 'You are Obsidian%'`,
          [DEFAULT_SYSTEM_PROMPT]
        );
      }

      const seededRow = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'slash_presets_seeded_v1'"
      );
      if (!seededRow) {
        const now = Date.now();
        for (const preset of DEFAULT_SLASH_PRESETS) {
          await db.runAsync(
            'INSERT OR IGNORE INTO slash_presets (id, command, prompt, description, created_at) VALUES (?, ?, ?, ?, ?)',
            [createId('slp'), preset.command, preset.prompt, preset.description, now]
          );
        }
        await db.runAsync(
          "INSERT OR REPLACE INTO settings (key, value) VALUES ('slash_presets_seeded_v1', '1')"
        );
      }

      return db;
    })();
  }
  return dbPromise;
}

function ensureMemoryDefaultWorkspace(): void {
  if (memoryStore.workspaces.length === 0) {
    const now = Date.now();
    memoryStore.workspaces.push({
      id: DEFAULT_WORKSPACE_ID,
      name: 'Personal',
      system_prompt: DEFAULT_SYSTEM_PROMPT,
      temperature: 0.7,
      rag_top_k: 4,
      chat_mode: 'chat',
      similarity_threshold: 0.15,
      history_window: 12,
      query_refusal_response: null,
      suggested_prompts_json: null,
      provider_override_json: null,
      created_at: now,
      updated_at: now,
    });
  }
  if (!memoryStore.settings.get('slash_presets_seeded_v1')) {
    const now = Date.now();
    for (const preset of DEFAULT_SLASH_PRESETS) {
      memoryStore.slashPresets.push({
        id: createId('slp'),
        command: preset.command,
        prompt: preset.prompt,
        description: preset.description,
        created_at: now,
      });
    }
    memoryStore.settings.set('slash_presets_seeded_v1', '1');
  }
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function initDatabase(): Promise<void> {
  await getDb();
  ensureMemoryDefaultWorkspace();
}

export async function listWorkspaces(): Promise<WorkspaceRecord[]> {
  const db = await getDb();
  if (!db) {
    ensureMemoryDefaultWorkspace();
    return [...memoryStore.workspaces].sort((a, b) => a.created_at - b.created_at);
  }
  return db.getAllAsync<WorkspaceRecord>('SELECT * FROM workspaces ORDER BY created_at ASC');
}

export async function createWorkspace(
  name: string,
  systemPrompt = DEFAULT_SYSTEM_PROMPT
): Promise<WorkspaceRecord> {
  const now = Date.now();
  const ws: WorkspaceRecord = {
    id: createId('ws'),
    name: name.trim() || 'Workspace',
    system_prompt: systemPrompt.trim() || DEFAULT_SYSTEM_PROMPT,
    temperature: 0.7,
    rag_top_k: 4,
    chat_mode: 'chat',
    similarity_threshold: 0.15,
    history_window: 12,
    created_at: now,
    updated_at: now,
  };
  const db = await getDb();
  if (!db) {
    ensureMemoryDefaultWorkspace();
    memoryStore.workspaces.push(ws);
    return ws;
  }
  await db.runAsync(
    'INSERT INTO workspaces (id, name, system_prompt, temperature, rag_top_k, chat_mode, similarity_threshold, history_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      ws.id,
      ws.name,
      ws.system_prompt,
      ws.temperature,
      ws.rag_top_k,
      ws.chat_mode,
      ws.similarity_threshold,
      ws.history_window,
      ws.created_at,
      ws.updated_at,
    ]
  );
  return ws;
}

async function recordPromptHistorySnapshot(
  db: SQLite.SQLiteDatabase | null,
  workspaceId: string,
  previousPrompt: string,
  nextPrompt: string
): Promise<void> {
  const prevClean = previousPrompt.trim();
  const nextClean = nextPrompt.trim();
  if (!prevClean || prevClean === nextClean) return;

  const entry: PromptHistoryRecord = {
    id: createId('ph'),
    workspace_id: workspaceId,
    prompt: prevClean,
    created_at: Date.now(),
  };

  if (!db) {
    const existing = memoryStore.promptHistory.filter((p) => p.workspace_id === workspaceId);
    if (existing[0]?.prompt === prevClean) return;
    memoryStore.promptHistory.unshift(entry);
    const keepIds = new Set(
      memoryStore.promptHistory
        .filter((p) => p.workspace_id === workspaceId)
        .slice(0, 15)
        .map((p) => p.id)
    );
    memoryStore.promptHistory = memoryStore.promptHistory.filter(
      (p) => p.workspace_id !== workspaceId || keepIds.has(p.id)
    );
    return;
  }

  const latest = await db.getFirstAsync<{ prompt: string }>(
    'SELECT prompt FROM prompt_history WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 1',
    [workspaceId]
  );
  if (latest?.prompt === prevClean) return;

  await db.runAsync(
    'INSERT INTO prompt_history (id, workspace_id, prompt, created_at) VALUES (?, ?, ?, ?)',
    [entry.id, entry.workspace_id, entry.prompt, entry.created_at]
  );
  await db.runAsync(
    `DELETE FROM prompt_history WHERE workspace_id = ? AND id NOT IN (
       SELECT id FROM prompt_history WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 15
     )`,
    [workspaceId, workspaceId]
  );
}

export async function renameWorkspace(id: string, name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) return;
  const now = Date.now();
  const db = await getDb();
  if (!db) {
    const ws = memoryStore.workspaces.find((w) => w.id === id);
    if (ws) {
      ws.name = clean;
      ws.updated_at = now;
    }
    return;
  }
  await db.runAsync('UPDATE workspaces SET name = ?, updated_at = ? WHERE id = ?', [
    clean,
    now,
    id,
  ]);
}

export async function deleteWorkspace(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    ensureMemoryDefaultWorkspace();
    if (memoryStore.workspaces.length <= 1) {
      throw new Error('Cannot delete the last remaining workspace.');
    }
    const convIds = new Set(
      memoryStore.conversations.filter((c) => c.workspace_id === id).map((c) => c.id)
    );
    memoryStore.conversations = memoryStore.conversations.filter((c) => c.workspace_id !== id);
    memoryStore.messages = memoryStore.messages.filter((m) => !convIds.has(m.conversation_id));
    memoryStore.documents = memoryStore.documents.filter((d) => d.workspace_id !== id);
    memoryStore.chunks = memoryStore.chunks.filter((c) => c.workspace_id !== id);
    memoryStore.memories = memoryStore.memories.filter((m) => m.workspace_id !== id);
    memoryStore.promptHistory = memoryStore.promptHistory.filter((p) => p.workspace_id !== id);
    memoryStore.workspaces = memoryStore.workspaces.filter((w) => w.id !== id);
    return;
  }

  const countRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM workspaces'
  );
  if ((countRow?.count ?? 0) <= 1) {
    throw new Error('Cannot delete the last remaining workspace.');
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('DELETE FROM prompt_history WHERE workspace_id = ?', [id]);
    await txn.runAsync('DELETE FROM memories WHERE workspace_id = ?', [id]);
    await txn.runAsync('DELETE FROM conversations WHERE workspace_id = ?', [id]);
    await txn.runAsync('DELETE FROM workspaces WHERE id = ?', [id]);
  });
}

export async function updateWorkspaceSystemPrompt(id: string, systemPrompt: string): Promise<void> {
  const now = Date.now();
  const db = await getDb();
  if (!db) {
    const ws = memoryStore.workspaces.find((w) => w.id === id);
    if (ws) {
      await recordPromptHistorySnapshot(null, id, ws.system_prompt, systemPrompt);
      ws.system_prompt = systemPrompt;
      ws.updated_at = now;
    }
    return;
  }
  const existing = await db.getFirstAsync<{ system_prompt: string }>(
    'SELECT system_prompt FROM workspaces WHERE id = ?',
    [id]
  );
  if (existing) {
    await recordPromptHistorySnapshot(db, id, existing.system_prompt, systemPrompt);
  }
  await db.runAsync('UPDATE workspaces SET system_prompt = ?, updated_at = ? WHERE id = ?', [
    systemPrompt,
    now,
    id,
  ]);
}

export interface WorkspaceSettingsPatch {
  chatMode?: WorkspaceChatMode;
  similarityThreshold?: number;
  historyWindow?: number;
  queryRefusalResponse?: string | null;
  suggestedPromptsJson?: string | null;
  providerOverrideJson?: string | null;
}

export async function updateWorkspaceSettings(
  id: string,
  systemPrompt: string,
  temperature: number,
  ragTopK: number,
  extra?: WorkspaceSettingsPatch
): Promise<void> {
  const now = Date.now();
  const clampedTemp = Math.min(1.5, Math.max(0, Number(temperature.toFixed(2))));
  const clampedTopK = Math.min(8, Math.max(1, Math.round(ragTopK)));
  const chatMode: WorkspaceChatMode = extra?.chatMode === 'query' ? 'query' : 'chat';
  const clampedThreshold =
    extra?.similarityThreshold !== undefined
      ? Math.min(0.8, Math.max(0.05, Number(extra.similarityThreshold.toFixed(2))))
      : undefined;
  const clampedWindow =
    extra?.historyWindow !== undefined
      ? Math.min(24, Math.max(4, Math.round(extra.historyWindow)))
      : undefined;

  const db = await getDb();
  if (!db) {
    const ws = memoryStore.workspaces.find((w) => w.id === id);
    if (ws) {
      await recordPromptHistorySnapshot(null, id, ws.system_prompt, systemPrompt);
      ws.system_prompt = systemPrompt;
      ws.temperature = clampedTemp;
      ws.rag_top_k = clampedTopK;
      if (extra?.chatMode) ws.chat_mode = chatMode;
      if (clampedThreshold !== undefined) ws.similarity_threshold = clampedThreshold;
      if (clampedWindow !== undefined) ws.history_window = clampedWindow;
      if (extra?.queryRefusalResponse !== undefined) {
        ws.query_refusal_response = extra.queryRefusalResponse;
      }
      if (extra?.suggestedPromptsJson !== undefined) {
        ws.suggested_prompts_json = extra.suggestedPromptsJson;
      }
      if (extra?.providerOverrideJson !== undefined) {
        ws.provider_override_json = extra.providerOverrideJson;
      }
      ws.updated_at = now;
    }
    return;
  }

  const existing = await db.getFirstAsync<{ system_prompt: string }>(
    'SELECT system_prompt FROM workspaces WHERE id = ?',
    [id]
  );
  if (existing) {
    await recordPromptHistorySnapshot(db, id, existing.system_prompt, systemPrompt);
  }

  await db.runAsync(
    `UPDATE workspaces
     SET system_prompt = ?,
         temperature = ?,
         rag_top_k = ?,
         chat_mode = COALESCE(?, chat_mode),
         similarity_threshold = COALESCE(?, similarity_threshold),
         history_window = COALESCE(?, history_window),
         query_refusal_response = CASE WHEN ? = 1 THEN ? ELSE query_refusal_response END,
         suggested_prompts_json = CASE WHEN ? = 1 THEN ? ELSE suggested_prompts_json END,
         provider_override_json = CASE WHEN ? = 1 THEN ? ELSE provider_override_json END,
         updated_at = ?
     WHERE id = ?`,
    [
      systemPrompt,
      clampedTemp,
      clampedTopK,
      extra?.chatMode ? chatMode : null,
      clampedThreshold ?? null,
      clampedWindow ?? null,
      extra?.queryRefusalResponse !== undefined ? 1 : 0,
      extra?.queryRefusalResponse ?? null,
      extra?.suggestedPromptsJson !== undefined ? 1 : 0,
      extra?.suggestedPromptsJson ?? null,
      extra?.providerOverrideJson !== undefined ? 1 : 0,
      extra?.providerOverrideJson ?? null,
      now,
      id,
    ]
  );
}

export async function deleteMessageRecord(messageId: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.messages = memoryStore.messages.filter((m) => m.id !== messageId);
    return;
  }
  await db.runAsync('DELETE FROM messages WHERE id = ?', [messageId]);
}

export async function updateMessageContent(messageId: string, content: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    const msg = memoryStore.messages.find((m) => m.id === messageId);
    if (msg) msg.content = content;
    return;
  }
  await db.runAsync('UPDATE messages SET content = ? WHERE id = ?', [content, messageId]);
}

export async function updateMessageContinuation(
  messageId: string,
  content: string,
  isTruncated: boolean,
  completionTokens?: number | null
): Promise<void> {
  const truncVal = isTruncated ? 1 : 0;
  const db = await getDb();
  if (!db) {
    const msg = memoryStore.messages.find((m) => m.id === messageId);
    if (msg) {
      msg.content = content;
      msg.is_truncated = truncVal;
      if (completionTokens !== undefined) msg.completion_tokens = completionTokens;
    }
    return;
  }
  await db.runAsync(
    'UPDATE messages SET content = ?, is_truncated = ?, completion_tokens = COALESCE(?, completion_tokens) WHERE id = ?',
    [content, truncVal, completionTokens ?? null, messageId]
  );
}

export async function deleteMessagesAfter(
  conversationId: string,
  createdAtExclusive: number
): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.messages = memoryStore.messages.filter(
      (m) => m.conversation_id !== conversationId || m.created_at <= createdAtExclusive
    );
    return;
  }
  await db.runAsync('DELETE FROM messages WHERE conversation_id = ? AND created_at > ?', [
    conversationId,
    createdAtExclusive,
  ]);
}

export async function listConversations(workspaceId?: string): Promise<ConversationRecord[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.conversations
      .filter((c) => !workspaceId || c.workspace_id === workspaceId)
      .sort((a, b) => b.updated_at - a.updated_at);
  }
  if (workspaceId) {
    return db.getAllAsync<ConversationRecord>(
      'SELECT * FROM conversations WHERE workspace_id = ? ORDER BY updated_at DESC',
      [workspaceId]
    );
  }
  return db.getAllAsync<ConversationRecord>('SELECT * FROM conversations ORDER BY updated_at DESC');
}

export async function createConversation(
  title = 'New Chat',
  modelId: string | null = null,
  workspaceId = DEFAULT_WORKSPACE_ID
): Promise<ConversationRecord> {
  const now = Date.now();
  const record: ConversationRecord = {
    id: createId('conv'),
    workspace_id: workspaceId,
    title,
    model_id: modelId,
    created_at: now,
    updated_at: now,
  };
  const db = await getDb();
  if (!db) {
    memoryStore.conversations.unshift(record);
    return record;
  }
  await db.runAsync(
    'INSERT INTO conversations (id, workspace_id, title, model_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      record.id,
      record.workspace_id,
      record.title,
      record.model_id,
      record.created_at,
      record.updated_at,
    ]
  );
  return record;
}

export async function updateConversationTitle(id: string, title: string): Promise<void> {
  const now = Date.now();
  const db = await getDb();
  if (!db) {
    const conv = memoryStore.conversations.find((c) => c.id === id);
    if (conv) {
      conv.title = title;
      conv.updated_at = now;
    }
    return;
  }
  await db.runAsync('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', [
    title,
    now,
    id,
  ]);
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.conversations = memoryStore.conversations.filter((c) => c.id !== id);
    memoryStore.messages = memoryStore.messages.filter((m) => m.conversation_id !== id);
    return;
  }
  await db.runAsync('DELETE FROM conversations WHERE id = ?', [id]);
}

interface RawMessageRow {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  model_id: string | null;
  tokens_per_sec: number | null;
  duration_ms: number | null;
  image_uri: string | null;
  image_data_url: string | null;
  citations_json: string | null;
  is_bookmarked: number | null;
  feedback: MessageFeedback;
  is_truncated: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  routed_note: string | null;
  created_at: number;
}

export async function listMessages(conversationId: string): Promise<MessageRecord[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => a.created_at - b.created_at);
  }
  const rows = await db.getAllAsync<RawMessageRow>(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC',
    [conversationId]
  );
  return rows.map((row) => {
    let citations: RagCitation[] | undefined;
    if (row.citations_json) {
      try {
        citations = JSON.parse(row.citations_json) as RagCitation[];
      } catch {
        citations = undefined;
      }
    }
    return {
      id: row.id,
      conversation_id: row.conversation_id,
      role: row.role,
      content: row.content,
      model_id: row.model_id,
      tokens_per_sec: row.tokens_per_sec,
      duration_ms: row.duration_ms ?? null,
      image_uri: row.image_uri ?? null,
      image_data_url: row.image_data_url ?? null,
      citations,
      is_bookmarked: row.is_bookmarked ?? 0,
      feedback: row.feedback ?? null,
      is_truncated: row.is_truncated ?? 0,
      prompt_tokens: row.prompt_tokens ?? null,
      completion_tokens: row.completion_tokens ?? null,
      routed_note: row.routed_note ?? null,
      created_at: row.created_at,
    };
  });
}

export interface AddMessageExtra {
  isTruncated?: boolean;
  promptTokens?: number | null;
  completionTokens?: number | null;
  routedNote?: string | null;
}

export async function addMessage(
  conversationId: string,
  role: MessageRole,
  content: string,
  modelId: string | null = null,
  tokensPerSec: number | null = null,
  citations?: RagCitation[],
  durationMs: number | null = null,
  imageDataUrl: string | null = null,
  imageUri: string | null = null,
  extra?: AddMessageExtra
): Promise<MessageRecord> {
  const now = Date.now();
  const record: MessageRecord = {
    id: createId('msg'),
    conversation_id: conversationId,
    role,
    content,
    model_id: modelId,
    tokens_per_sec: tokensPerSec,
    duration_ms: durationMs,
    image_uri: imageUri,
    image_data_url: imageDataUrl,
    citations: citations && citations.length > 0 ? citations : undefined,
    is_bookmarked: 0,
    feedback: null,
    is_truncated: extra?.isTruncated ? 1 : 0,
    prompt_tokens: extra?.promptTokens ?? null,
    completion_tokens: extra?.completionTokens ?? null,
    routed_note: extra?.routedNote ?? null,
    created_at: now,
  };
  const db = await getDb();
  if (!db) {
    memoryStore.messages.push(record);
    const conv = memoryStore.conversations.find((c) => c.id === conversationId);
    if (conv) conv.updated_at = now;
    return record;
  }
  await db.runAsync(
    `INSERT INTO messages (
       id, conversation_id, role, content, model_id, tokens_per_sec, duration_ms,
       image_uri, image_data_url, citations_json, is_bookmarked, feedback,
       is_truncated, prompt_tokens, completion_tokens, routed_note, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      record.conversation_id,
      record.role,
      record.content,
      record.model_id,
      record.tokens_per_sec,
      record.duration_ms ?? null,
      record.image_uri ?? null,
      record.image_data_url ?? null,
      record.citations ? JSON.stringify(record.citations) : null,
      0,
      null,
      record.is_truncated ?? 0,
      record.prompt_tokens ?? null,
      record.completion_tokens ?? null,
      record.routed_note ?? null,
      record.created_at,
    ]
  );
  await db.runAsync('UPDATE conversations SET updated_at = ? WHERE id = ?', [now, conversationId]);
  return record;
}

export async function toggleMessageBookmark(messageId: string, bookmarked: boolean): Promise<void> {
  const val = bookmarked ? 1 : 0;
  const db = await getDb();
  if (!db) {
    const msg = memoryStore.messages.find((m) => m.id === messageId);
    if (msg) msg.is_bookmarked = val;
    return;
  }
  await db.runAsync('UPDATE messages SET is_bookmarked = ? WHERE id = ?', [val, messageId]);
}

export async function setMessageFeedback(
  messageId: string,
  feedback: MessageFeedback
): Promise<void> {
  const db = await getDb();
  if (!db) {
    const msg = memoryStore.messages.find((m) => m.id === messageId);
    if (msg) msg.feedback = feedback;
    return;
  }
  await db.runAsync('UPDATE messages SET feedback = ? WHERE id = ?', [feedback, messageId]);
}

export async function saveAiOutputReport(
  messageId: string,
  conversationId: string,
  reason: string,
  excerpt: string
): Promise<AiOutputReportRecord> {
  const report: AiOutputReportRecord = {
    id: createId('rep'),
    message_id: messageId,
    conversation_id: conversationId,
    reason: reason.trim() || 'Inaccurate or harmful output',
    excerpt: excerpt.slice(0, 500),
    created_at: Date.now(),
  };
  const db = await getDb();
  if (!db) {
    memoryStore.aiReports.unshift(report);
    return report;
  }
  await db.runAsync(
    'INSERT INTO ai_reports (id, message_id, conversation_id, reason, excerpt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      report.id,
      report.message_id,
      report.conversation_id,
      report.reason,
      report.excerpt,
      report.created_at,
    ]
  );
  return report;
}

export async function forkConversationFromMessage(
  sourceConversationId: string,
  targetMessageId: string
): Promise<ConversationRecord> {
  const existingMsgs = await listMessages(sourceConversationId);
  const targetIdx = existingMsgs.findIndex((m) => m.id === targetMessageId);
  if (targetIdx === -1) {
    throw new Error('Target message not found for fork.');
  }
  const sliced = existingMsgs.slice(0, targetIdx + 1);
  const targetMsg = sliced[sliced.length - 1];
  const snippet = targetMsg.content.replace(/\s+/g, ' ').trim().slice(0, 26);
  const title = snippet ? `Fork · ${snippet}${targetMsg.content.length > 26 ? '...' : ''}` : 'Forked Thread';

  const db = await getDb();
  if (!db) {
    const srcConv = memoryStore.conversations.find((c) => c.id === sourceConversationId);
    const forked = await createConversation(
      title,
      srcConv?.model_id ?? null,
      srcConv?.workspace_id ?? DEFAULT_WORKSPACE_ID
    );
    const baseTime = Date.now();
    sliced.forEach((m, idx) => {
      memoryStore.messages.push({
        ...m,
        id: createId('msg'),
        conversation_id: forked.id,
        created_at: baseTime + idx,
      });
    });
    return forked;
  }

  const srcConv = await db.getFirstAsync<ConversationRecord>(
    'SELECT * FROM conversations WHERE id = ?',
    [sourceConversationId]
  );
  const forked = await createConversation(
    title,
    srcConv?.model_id ?? null,
    srcConv?.workspace_id ?? DEFAULT_WORKSPACE_ID
  );

  const baseTime = Date.now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (let idx = 0; idx < sliced.length; idx++) {
      const m = sliced[idx];
      await txn.runAsync(
        `INSERT INTO messages (
           id, conversation_id, role, content, model_id, tokens_per_sec, duration_ms,
           image_uri, image_data_url, citations_json, is_bookmarked, feedback,
           is_truncated, prompt_tokens, completion_tokens, routed_note, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          createId('msg'),
          forked.id,
          m.role,
          m.content,
          m.model_id,
          m.tokens_per_sec,
          m.duration_ms ?? null,
          m.image_uri ?? null,
          m.image_data_url ?? null,
          m.citations ? JSON.stringify(m.citations) : null,
          m.is_bookmarked ?? 0,
          m.feedback ?? null,
          m.is_truncated ?? 0,
          m.prompt_tokens ?? null,
          m.completion_tokens ?? null,
          m.routed_note ?? null,
          baseTime + idx,
        ]
      );
    }
  });
  return forked;
}

export async function listWorkspaceDocuments(workspaceId: string): Promise<DocumentRecord[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.documents
      .filter((d) => d.workspace_id === workspaceId)
      .sort((a, b) => b.created_at - a.created_at);
  }
  return db.getAllAsync<DocumentRecord>(
    'SELECT * FROM documents WHERE workspace_id = ? ORDER BY created_at DESC',
    [workspaceId]
  );
}

export async function saveIndexedDocument(
  workspaceId: string,
  filename: string,
  mimeType: string,
  sizeBytes: number,
  embeddingMode: 'dense' | 'lexical',
  chunks: { chunkIndex: number; content: string; embeddingJson: string | null }[],
  sourceType: DocumentSourceType = 'file'
): Promise<DocumentRecord> {
  const doc: DocumentRecord = {
    id: createId('doc'),
    workspace_id: workspaceId,
    filename,
    mime_type: mimeType,
    size_bytes: sizeBytes,
    chunk_count: chunks.length,
    embedding_mode: embeddingMode,
    is_pinned: 1,
    source_type: sourceType,
    created_at: Date.now(),
  };

  const db = await getDb();
  if (!db) {
    memoryStore.documents.unshift(doc);
    for (const c of chunks) {
      memoryStore.chunks.push({
        id: createId('chk'),
        document_id: doc.id,
        workspace_id: workspaceId,
        filename,
        chunk_index: c.chunkIndex,
        content: c.content,
        embedding_json: c.embeddingJson,
      });
    }
    return doc;
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      'INSERT INTO documents (id, workspace_id, filename, mime_type, size_bytes, chunk_count, embedding_mode, is_pinned, source_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        doc.id,
        doc.workspace_id,
        doc.filename,
        doc.mime_type,
        doc.size_bytes,
        doc.chunk_count,
        doc.embedding_mode,
        doc.is_pinned,
        doc.source_type,
        doc.created_at,
      ]
    );
    for (const c of chunks) {
      await txn.runAsync(
        'INSERT INTO document_chunks (id, document_id, workspace_id, chunk_index, content, embedding_json) VALUES (?, ?, ?, ?, ?, ?)',
        [createId('chk'), doc.id, workspaceId, c.chunkIndex, c.content, c.embeddingJson]
      );
    }
  });

  return doc;
}

export async function toggleDocumentPinned(documentId: string, pinned: boolean): Promise<void> {
  const val = pinned ? 1 : 0;
  const db = await getDb();
  if (!db) {
    const doc = memoryStore.documents.find((d) => d.id === documentId);
    if (doc) doc.is_pinned = val;
    return;
  }
  await db.runAsync('UPDATE documents SET is_pinned = ? WHERE id = ?', [val, documentId]);
}

export async function listDocumentChunks(documentId: string): Promise<StoredChunkRow[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.chunks
      .filter((c) => c.document_id === documentId)
      .sort((a, b) => a.chunk_index - b.chunk_index);
  }
  return db.getAllAsync<StoredChunkRow>(
    `SELECT dc.id, dc.document_id, d.filename, dc.chunk_index, dc.content, dc.embedding_json
     FROM document_chunks dc
     INNER JOIN documents d ON d.id = dc.document_id
     WHERE dc.document_id = ?
     ORDER BY dc.chunk_index ASC`,
    [documentId]
  );
}

export async function deleteDocumentRecord(documentId: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.documents = memoryStore.documents.filter((d) => d.id !== documentId);
    memoryStore.chunks = memoryStore.chunks.filter((c) => c.document_id !== documentId);
    return;
  }
  await db.runAsync('DELETE FROM documents WHERE id = ?', [documentId]);
}

export async function listWorkspaceChunks(workspaceId: string): Promise<StoredChunkRow[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.chunks.filter((c) => {
      if (c.workspace_id !== workspaceId) return false;
      const doc = memoryStore.documents.find((d) => d.id === c.document_id);
      return !doc || doc.is_pinned !== 0;
    });
  }
  return db.getAllAsync<StoredChunkRow>(
    `SELECT dc.id, dc.document_id, d.filename, dc.chunk_index, dc.content, dc.embedding_json
     FROM document_chunks dc
     INNER JOIN documents d ON d.id = dc.document_id
     WHERE dc.workspace_id = ? AND COALESCE(d.is_pinned, 1) = 1`,
    [workspaceId]
  );
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  if (!db) {
    return memoryStore.settings.get(key) ?? null;
  }
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.settings.set(key, value);
    return;
  }
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
}

interface CustomModelRow {
  id: string;
  name: string;
  family: string;
  quantization: string;
  size_bytes: number;
  ram_required_gb: number;
  license: string;
  description: string;
  filename: string;
  download_url: string;
}

export async function listCustomModels(): Promise<LocalModelSpec[]> {
  const db = await getDb();
  if (!db) {
    return [...memoryStore.customModels];
  }
  const rows = await db.getAllAsync<CustomModelRow>(
    'SELECT id, name, family, quantization, size_bytes, ram_required_gb, license, description, filename, download_url FROM custom_models ORDER BY created_at DESC'
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    family: r.family,
    quantization: r.quantization,
    sizeBytes: r.size_bytes,
    ramRequiredGb: r.ram_required_gb,
    license: r.license,
    description: r.description,
    filename: r.filename,
    downloadUrl: r.download_url,
    role: 'chat',
    isCustom: true,
  }));
}

export async function saveCustomModel(model: LocalModelSpec): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.customModels.unshift({ ...model, isCustom: true });
    return;
  }
  await db.runAsync(
    'INSERT INTO custom_models (id, name, family, quantization, size_bytes, ram_required_gb, license, description, filename, download_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      model.id,
      model.name,
      model.family,
      model.quantization,
      model.sizeBytes,
      model.ramRequiredGb,
      model.license,
      model.description,
      model.filename,
      model.downloadUrl,
      Date.now(),
    ]
  );
}

export async function deleteCustomModelRecord(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.customModels = memoryStore.customModels.filter((m) => m.id !== id);
    return;
  }
  await db.runAsync('DELETE FROM custom_models WHERE id = ?', [id]);
}

export async function clearConversationMessages(conversationId: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.messages = memoryStore.messages.filter((m) => m.conversation_id !== conversationId);
    return;
  }
  await db.runAsync('DELETE FROM messages WHERE conversation_id = ?', [conversationId]);
}

export async function listMemories(workspaceId: string): Promise<MemoryItem[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.memories
      .filter((m) => m.scope === 'global' || m.workspace_id === workspaceId)
      .sort((a, b) => b.created_at - a.created_at);
  }
  return db.getAllAsync<MemoryItem>(
    "SELECT id, scope, workspace_id, content, created_at FROM memories WHERE scope = 'global' OR workspace_id = ? ORDER BY created_at DESC",
    [workspaceId]
  );
}

export async function addMemoryRecord(
  content: string,
  scope: MemoryScope,
  workspaceId: string | null
): Promise<MemoryItem> {
  const item: MemoryItem = {
    id: createId('mem'),
    scope,
    workspace_id: scope === 'global' ? null : workspaceId,
    content: content.trim(),
    created_at: Date.now(),
  };
  const db = await getDb();
  if (!db) {
    memoryStore.memories.unshift(item);
    return item;
  }
  await db.runAsync(
    'INSERT INTO memories (id, scope, workspace_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
    [item.id, item.scope, item.workspace_id, item.content, item.created_at]
  );
  return item;
}

export async function deleteMemoryRecord(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.memories = memoryStore.memories.filter((m) => m.id !== id);
    return;
  }
  await db.runAsync('DELETE FROM memories WHERE id = ?', [id]);
}

export async function updateMemoryRecord(id: string, content: string): Promise<void> {
  const clean = content.trim();
  if (!clean) return;
  const db = await getDb();
  if (!db) {
    const item = memoryStore.memories.find((m) => m.id === id);
    if (item) item.content = clean;
    return;
  }
  await db.runAsync('UPDATE memories SET content = ? WHERE id = ?', [clean, id]);
}

export async function toggleMemoryScope(
  id: string,
  nextScope: MemoryScope,
  workspaceId: string
): Promise<void> {
  const targetWorkspaceId = nextScope === 'global' ? null : workspaceId;
  const db = await getDb();
  if (!db) {
    const item = memoryStore.memories.find((m) => m.id === id);
    if (item) {
      item.scope = nextScope;
      item.workspace_id = targetWorkspaceId;
    }
    return;
  }
  await db.runAsync('UPDATE memories SET scope = ?, workspace_id = ? WHERE id = ?', [
    nextScope,
    targetWorkspaceId,
    id,
  ]);
}

export async function listPromptHistory(workspaceId: string): Promise<PromptHistoryRecord[]> {
  const db = await getDb();
  if (!db) {
    return memoryStore.promptHistory
      .filter((p) => p.workspace_id === workspaceId)
      .sort((a, b) => b.created_at - a.created_at);
  }
  return db.getAllAsync<PromptHistoryRecord>(
    'SELECT id, workspace_id, prompt, created_at FROM prompt_history WHERE workspace_id = ? ORDER BY created_at DESC',
    [workspaceId]
  );
}

export async function deletePromptHistoryItem(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.promptHistory = memoryStore.promptHistory.filter((p) => p.id !== id);
    return;
  }
  await db.runAsync('DELETE FROM prompt_history WHERE id = ?', [id]);
}

export async function listPromptVariables(): Promise<PromptVariableRecord[]> {
  const db = await getDb();
  if (!db) {
    return [...memoryStore.promptVariables].sort((a, b) => a.key.localeCompare(b.key));
  }
  return db.getAllAsync<PromptVariableRecord>(
    'SELECT key, value, updated_at FROM prompt_variables ORDER BY key ASC'
  );
}

export async function upsertPromptVariable(
  rawKey: string,
  value: string
): Promise<PromptVariableRecord> {
  const key = normalizePromptVariableKey(rawKey);
  if (!key) throw new Error('Enter a valid variable name.');
  const record: PromptVariableRecord = {
    key,
    value: value.trim(),
    updated_at: Date.now(),
  };
  const db = await getDb();
  if (!db) {
    const idx = memoryStore.promptVariables.findIndex((v) => v.key === key);
    if (idx >= 0) memoryStore.promptVariables[idx] = record;
    else memoryStore.promptVariables.push(record);
    return record;
  }
  await db.runAsync(
    'INSERT INTO prompt_variables (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [record.key, record.value, record.updated_at]
  );
  return record;
}

export async function deletePromptVariable(key: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.promptVariables = memoryStore.promptVariables.filter((v) => v.key !== key);
    return;
  }
  await db.runAsync('DELETE FROM prompt_variables WHERE key = ?', [key]);
}

export async function listSlashPresets(): Promise<SlashPresetRecord[]> {
  const db = await getDb();
  if (!db) {
    ensureMemoryDefaultWorkspace();
    return [...memoryStore.slashPresets].sort((a, b) => a.command.localeCompare(b.command));
  }
  return db.getAllAsync<SlashPresetRecord>(
    'SELECT id, command, prompt, description, created_at FROM slash_presets ORDER BY command ASC'
  );
}

export async function upsertSlashPreset(input: {
  id?: string;
  command: string;
  prompt: string;
  description?: string;
}): Promise<SlashPresetRecord> {
  const command = normalizeSlashCommandName(input.command);
  if (!command) throw new Error('Enter a valid slash command (e.g. /eli5).');
  if (RESERVED_SLASH_COMMANDS.has(command)) {
    throw new Error(`${command} is a built-in command and cannot be overwritten.`);
  }
  const prompt = input.prompt.trim();
  if (!prompt) throw new Error('Enter the prompt expansion text.');

  const record: SlashPresetRecord = {
    id: input.id || createId('slp'),
    command,
    prompt,
    description: (input.description ?? '').trim() || prompt.slice(0, 60),
    created_at: Date.now(),
  };

  const db = await getDb();
  if (!db) {
    ensureMemoryDefaultWorkspace();
    const idx = memoryStore.slashPresets.findIndex(
      (p) => p.id === record.id || p.command === record.command
    );
    if (idx >= 0) {
      memoryStore.slashPresets[idx] = { ...record, id: memoryStore.slashPresets[idx].id };
      return memoryStore.slashPresets[idx];
    }
    memoryStore.slashPresets.push(record);
    return record;
  }

  await db.runAsync(
    `INSERT INTO slash_presets (id, command, prompt, description, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(command) DO UPDATE SET prompt = excluded.prompt, description = excluded.description`,
    [record.id, record.command, record.prompt, record.description, record.created_at]
  );
  const saved = await db.getFirstAsync<SlashPresetRecord>(
    'SELECT id, command, prompt, description, created_at FROM slash_presets WHERE command = ?',
    [record.command]
  );
  return saved ?? record;
}

export async function deleteSlashPreset(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryStore.slashPresets = memoryStore.slashPresets.filter((p) => p.id !== id);
    return;
  }
  await db.runAsync('DELETE FROM slash_presets WHERE id = ?', [id]);
}

/**
 * Deletes all chats, workspace docs/chunks, memories, custom prompt history/variables,
 * AI reports, and remote settings while leaving downloaded GGUF binaries untouched and
 * recreating the clean Personal default workspace.
 */
export async function wipeAllWorkspaceData(): Promise<void> {
  const now = Date.now();
  const db = await getDb();
  if (!db) {
    memoryStore.messages = [];
    memoryStore.conversations = [];
    memoryStore.chunks = [];
    memoryStore.documents = [];
    memoryStore.memories = [];
    memoryStore.promptHistory = [];
    memoryStore.promptVariables = [];
    memoryStore.aiReports = [];
    memoryStore.workspaces = [];
    memoryStore.settings.delete('remote_provider_config');
    memoryStore.settings.delete('remote_configs_by_provider');
    memoryStore.settings.delete('execution_mode');
    memoryStore.settings.delete('biometric_lock_enabled');
    ensureMemoryDefaultWorkspace();
    return;
  }

  await db.execAsync(`
    DELETE FROM messages;
    DELETE FROM conversations;
    DELETE FROM document_chunks;
    DELETE FROM documents;
    DELETE FROM memories;
    DELETE FROM prompt_history;
    DELETE FROM prompt_variables;
    DELETE FROM ai_reports;
    DELETE FROM workspaces;
    DELETE FROM settings WHERE key IN (
      'remote_provider_config',
      'remote_configs_by_provider',
      'execution_mode',
      'biometric_lock_enabled'
    );
  `);

  await db.runAsync(
    'INSERT OR IGNORE INTO workspaces (id, name, system_prompt, temperature, rag_top_k, chat_mode, similarity_threshold, history_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [DEFAULT_WORKSPACE_ID, 'Personal', DEFAULT_SYSTEM_PROMPT, 0.7, 4, 'chat', 0.15, 12, now, now]
  );
}
