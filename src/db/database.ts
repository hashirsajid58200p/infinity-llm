import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import type { LocalModelSpec } from '@/constants/models';
import type { MemoryItem, MemoryScope } from '@/services/memoryService';
import type { RagCitation, StoredChunkRow } from '@/services/rag/vectorSearch';

export type MessageRole = 'system' | 'user' | 'assistant';

export type WorkspaceChatMode = 'chat' | 'query';
export type DocumentSourceType = 'file' | 'url' | 'note';

export interface WorkspaceRecord {
  id: string;
  name: string;
  system_prompt: string;
  temperature: number;
  rag_top_k: number;
  chat_mode: WorkspaceChatMode;
  similarity_threshold: number;
  history_window: number;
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
  image_data_url?: string | null;
  citations?: RagCitation[];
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
import { DEFAULT_SYSTEM_PROMPT } from '@/constants/prompts';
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
      created_at: now,
      updated_at: now,
    });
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

export async function updateWorkspaceSystemPrompt(id: string, systemPrompt: string): Promise<void> {
  const now = Date.now();
  const db = await getDb();
  if (!db) {
    const ws = memoryStore.workspaces.find((w) => w.id === id);
    if (ws) {
      ws.system_prompt = systemPrompt;
      ws.updated_at = now;
    }
    return;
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
      ws.system_prompt = systemPrompt;
      ws.temperature = clampedTemp;
      ws.rag_top_k = clampedTopK;
      if (extra?.chatMode) ws.chat_mode = chatMode;
      if (clampedThreshold !== undefined) ws.similarity_threshold = clampedThreshold;
      if (clampedWindow !== undefined) ws.history_window = clampedWindow;
      ws.updated_at = now;
    }
    return;
  }
  await db.runAsync(
    `UPDATE workspaces
     SET system_prompt = ?,
         temperature = ?,
         rag_top_k = ?,
         chat_mode = COALESCE(?, chat_mode),
         similarity_threshold = COALESCE(?, similarity_threshold),
         history_window = COALESCE(?, history_window),
         updated_at = ?
     WHERE id = ?`,
    [
      systemPrompt,
      clampedTemp,
      clampedTopK,
      extra?.chatMode ? chatMode : null,
      clampedThreshold ?? null,
      clampedWindow ?? null,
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
  image_data_url: string | null;
  citations_json: string | null;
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
      image_data_url: row.image_data_url ?? null,
      citations,
      created_at: row.created_at,
    };
  });
}

export async function addMessage(
  conversationId: string,
  role: MessageRole,
  content: string,
  modelId: string | null = null,
  tokensPerSec: number | null = null,
  citations?: RagCitation[],
  durationMs: number | null = null,
  imageDataUrl: string | null = null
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
    image_data_url: imageDataUrl,
    citations: citations && citations.length > 0 ? citations : undefined,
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
    'INSERT INTO messages (id, conversation_id, role, content, model_id, tokens_per_sec, duration_ms, image_data_url, citations_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      record.id,
      record.conversation_id,
      record.role,
      record.content,
      record.model_id,
      record.tokens_per_sec,
      record.duration_ms ?? null,
      record.image_data_url ?? null,
      record.citations ? JSON.stringify(record.citations) : null,
      record.created_at,
    ]
  );
  await db.runAsync('UPDATE conversations SET updated_at = ? WHERE id = ?', [now, conversationId]);
  return record;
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
