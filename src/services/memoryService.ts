export type MemoryScope = 'global' | 'workspace';

export interface MemoryItem {
  id: string;
  scope: MemoryScope;
  workspace_id: string | null;
  content: string;
  created_at: number;
}

const MAX_INJECTED_PER_SCOPE = 5;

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
