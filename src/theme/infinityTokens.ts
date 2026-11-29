/**
 * Infinity LLM & Platinum Design Tokens
 * Adapted from Reclaim's zero-grey pure-black surface discipline,
 * paired with brushed silver highlights for Local AI.
 */

export const INFINITY_TOKENS = {
  // Core Canvas & Surfaces
  bgInfinity: '#050507',
  bgCarbon: '#0D0D10',
  bgElevated: '#16161B',
  bgGlass: 'rgba(22, 22, 27, 0.72)',
  bgUserBubble: 'rgba(244, 244, 245, 0.08)',

  // Silver & Platinum Accents
  silverMist: 'rgba(228, 228, 231, 0.14)',
  silverBorder: 'rgba(255, 255, 255, 0.09)',
  silverRim: 'rgba(255, 255, 255, 0.22)',
  silverGlow: 'rgba(244, 244, 245, 0.35)',

  // Typography
  textPlatinum: '#F4F4F5',
  textChrome: '#A1A1AA',
  textGraphite: '#71717A',

  // Status
  statusReady: '#E4E4E7',
  statusActive: '#22C55E',
  statusWarn: '#F59E0B',
  statusDanger: '#EF4444',
} as const;

export type InfinityTokenKey = keyof typeof INFINITY_TOKENS;

export const QUICK_PROMPT_PRESETS = [
  {
    id: 'summarize-notes',
    title: 'Summarize private notes',
    prompt: 'Summarize the key takeaways and action items from my notes:',
  },
  {
    id: 'debug-code',
    title: 'Review & refactor code',
    prompt: 'Review this code snippet for bugs, edge cases, and cleaner structure:',
  },
  {
    id: 'draft-outline',
    title: 'Structure a project plan',
    prompt: 'Create a clear step-by-step execution plan for:',
  },
] as const;
