import type { PromptBarCommand } from '@/dom/components/PromptBar';

export interface SlashPresetRecord {
  id: string;
  command: string;
  prompt: string;
  description: string;
  created_at: number;
}

export const SLASH_COMMAND_CATALOG: PromptBarCommand[] = [
  { key: 'new', name: '/new', description: 'Start a fresh offline thread' },
  { key: 'clear', name: '/clear', description: 'Clear messages in current thread' },
  { key: 'reset', name: '/reset', description: 'Alias for /clear (reset thread)' },
  { key: 'remember', name: '/remember', description: 'Save a persistent memory (/remember <fact>)' },
  { key: 'summarize', name: '/summarize', description: 'Summarize this thread or workspace docs' },
  { key: 'rag', name: '/rag', description: 'Toggle local RAG (/rag on | /rag off)' },
  { key: 'export', name: '/export', description: 'Export thread (/export or /export json)' },
  { key: 'stats', name: '/stats', description: 'Show local model & memory stats' },
  { key: 'models', name: '/models', description: 'Open GGUF model manager' },
  { key: 'orb', name: '/orb', description: 'Enter distraction-free Orb mode' },
];

export const RESERVED_SLASH_COMMANDS = new Set(
  SLASH_COMMAND_CATALOG.map((c) => c.name.toLowerCase())
);

export const DEFAULT_SLASH_PRESETS: Omit<SlashPresetRecord, 'id' | 'created_at'>[] = [
  {
    command: '/eli5',
    description: 'Explain simply with an everyday analogy',
    prompt: 'Explain the following in plain, simple language using a concrete everyday analogy:',
  },
  {
    command: '/bullets',
    description: 'Concise bullet-point key takeaways',
    prompt: 'Respond with concise, scannable bullet points highlighting only the key takeaways:',
  },
  {
    command: '/fix-code',
    description: 'Find bugs, edge cases & fix code',
    prompt: 'Identify any bugs, edge cases, and performance issues in this code, then provide the corrected version:',
  },
];

export function normalizeSlashCommandName(rawCommand: string): string {
  const cleaned = rawCommand
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-');
  return cleaned ? `/${cleaned}` : '';
}

export function buildMergedSlashCatalog(presets: SlashPresetRecord[]): PromptBarCommand[] {
  const customItems: PromptBarCommand[] = presets.map((p) => ({
    key: `preset:${p.id}`,
    name: normalizeSlashCommandName(p.command),
    description: p.description || p.prompt.slice(0, 64),
  }));
  return [...SLASH_COMMAND_CATALOG, ...customItems];
}

/**
 * Expands user-defined `/preset` commands anywhere in a prompt using word-boundary matching
 * (so `/eli5` never accidentally expands `/eli5-plus` and multiple presets can compose).
 */
export function expandSlashPresets(
  input: string,
  presets: SlashPresetRecord[]
): { expandedText: string; matchedCommands: string[] } {
  if (!input.includes('/') || presets.length === 0) {
    return { expandedText: input, matchedCommands: [] };
  }

  const presetLookup = new Map<string, SlashPresetRecord>();
  for (const preset of presets) {
    const cmd = normalizeSlashCommandName(preset.command);
    if (cmd && !RESERVED_SLASH_COMMANDS.has(cmd)) {
      presetLookup.set(cmd.toLowerCase(), preset);
    }
  }
  if (presetLookup.size === 0) {
    return { expandedText: input, matchedCommands: [] };
  }

  const matchedCommands: string[] = [];
  const expandedText = input
    .replace(/(^|\s)(\/[a-z0-9_-]+)(?=\s|$)/gi, (full, prefix: string, cmdToken: string) => {
      const hit = presetLookup.get(cmdToken.toLowerCase());
      if (!hit) return full;
      matchedCommands.push(normalizeSlashCommandName(hit.command));
      return `${prefix}${hit.prompt}`;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { expandedText, matchedCommands };
}

export type ParsedSlashCommand =
  | { type: 'new' }
  | { type: 'clear' }
  | { type: 'models' }
  | { type: 'orb' }
  | { type: 'export'; format?: 'md' | 'json' }
  | { type: 'stats' }
  | { type: 'summarize' }
  | { type: 'rag'; enabled: boolean }
  | { type: 'remember'; content: string }
  | { type: 'none' };

export function parseSlashCommand(input: string): ParsedSlashCommand {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return { type: 'none' };

  const [cmdRaw, ...rest] = trimmed.split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const arg = rest.join(' ').trim();

  switch (cmd) {
    case '/new':
      return { type: 'new' };
    case '/clear':
    case '/reset':
      return { type: 'clear' };
    case '/models':
      return { type: 'models' };
    case '/orb':
      return { type: 'orb' };
    case '/export':
      return arg.toLowerCase() === 'json' ? { type: 'export', format: 'json' } : { type: 'export' };
    case '/stats':
      return { type: 'stats' };
    case '/summarize':
      return { type: 'summarize' };
    case '/rag':
      if (arg.toLowerCase() === 'off' || arg.toLowerCase() === 'false') {
        return { type: 'rag', enabled: false };
      }
      return { type: 'rag', enabled: true };
    case '/remember':
      return arg ? { type: 'remember', content: arg } : { type: 'none' };
    default:
      return { type: 'none' };
  }
}
