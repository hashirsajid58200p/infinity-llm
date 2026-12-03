import { parseThinkBlocks } from '@/services/streamParser';

export type MemoryScope = 'global' | 'workspace';

export interface MemoryItem {
  id: string;
  scope: MemoryScope;
  workspace_id: string | null;
  content: string;
  created_at: number;
}

export interface ExtractedMemoryCandidate {
  content: string;
  scope: MemoryScope;
}

const MAX_INJECTED_PER_SCOPE = 5;
const MAX_EXTRACTED_CANDIDATES = 5;

/**
 * Formats persistent global + workspace memories (mirroring AnythingLLM's memory injection)
 * into a concise system prompt addendum.
 */
export function formatMemoriesForPrompt(memories: MemoryItem[]): string {
  if (memories.length === 0) return '';

  const global = memories
    .filter((m) => m.scope === 'global')
    .slice(0, MAX_INJECTED_PER_SCOPE);
  const workspace = memories
    .filter((m) => m.scope === 'workspace')
    .slice(0, MAX_INJECTED_PER_SCOPE);

  const sections: string[] = [];
  if (global.length > 0) {
    sections.push(
      'Global user facts:\n' + global.map((m) => `- ${m.content}`).join('\n')
    );
  }
  if (workspace.length > 0) {
    sections.push(
      'Workspace context memories:\n' + workspace.map((m) => `- ${m.content}`).join('\n')
    );
  }

  if (sections.length === 0) return '';

  return [
    'Remembered facts about the user and workspace (use naturally when relevant):',
    ...sections,
  ].join('\n\n');
}

export function buildMemoryExtractionPrompt(
  recentTurns: { role: 'system' | 'user' | 'assistant'; content: string }[],
  existingMemories: MemoryItem[]
): { role: 'system' | 'user'; content: string }[] {
  const transcript = recentTurns
    .filter((m) => m.role !== 'system' && m.content.trim().length > 0)
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 600)}`)
    .join('\n');

  const existingList =
    existingMemories.length > 0
      ? existingMemories.map((m) => `- [${m.scope}] ${m.content}`).join('\n')
      : '(none)';

  return [
    {
      role: 'system',
      content:
        'You extract durable, reusable facts about the user or current project from chat transcripts. Output ONLY a JSON array of up to 5 objects like [{"content":"...","scope":"global"|"workspace"}]. Skip transient greetings, one-off questions, and anything already listed in Existing Memories.',
    },
    {
      role: 'user',
      content: `Existing Memories:\n${existingList}\n\nRecent Transcript:\n${transcript}\n\nReturn JSON array only:`,
    },
  ];
}

function normalizeMemoryKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

export function parseExtractedMemories(
  rawResponse: string,
  existingMemories: MemoryItem[] = []
): ExtractedMemoryCandidate[] {
  const cleaned = parseThinkBlocks(rawResponse).content || rawResponse;
  const jsonMatch = cleaned.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set(existingMemories.map((m) => normalizeMemoryKey(m.content)));
  const candidates: ExtractedMemoryCandidate[] = [];

  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const rawContent =
      typeof (entry as { content?: unknown }).content === 'string'
        ? (entry as { content: string }).content.trim()
        : '';
    if (rawContent.length < 4) continue;
    const key = normalizeMemoryKey(rawContent);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const rawScope = (entry as { scope?: unknown }).scope;
    const scope: MemoryScope = rawScope === 'global' ? 'global' : 'workspace';
    candidates.push({
      content: rawContent.slice(0, 220),
      scope,
    });
    if (candidates.length >= MAX_EXTRACTED_CANDIDATES) break;
  }

  return candidates;
}
