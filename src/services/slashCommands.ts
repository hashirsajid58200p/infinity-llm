import type { PromptBarCommand } from '@/dom/components/PromptBar';

export const SLASH_COMMAND_CATALOG: PromptBarCommand[] = [
  { key: 'new', name: '/new', description: 'Start a fresh offline thread' },
  { key: 'clear', name: '/clear', description: 'Clear messages in current thread' },
  { key: 'remember', name: '/remember', description: 'Save a persistent memory (/remember <fact>)' },
  { key: 'summarize', name: '/summarize', description: 'Summarize this thread or workspace docs' },
  { key: 'rag', name: '/rag', description: 'Toggle local RAG (/rag on | /rag off)' },
  { key: 'export', name: '/export', description: 'Export thread (/export or /export json)' },
  { key: 'stats', name: '/stats', description: 'Show local model & memory stats' },
  { key: 'models', name: '/models', description: 'Open GGUF model manager' },
  { key: 'orb', name: '/orb', description: 'Enter distraction-free Orb mode' },
];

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
