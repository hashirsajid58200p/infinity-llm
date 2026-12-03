import { computeInferenceProfile } from '@/services/deviceProfile';
import type { ExecutionMode, RemoteProviderId } from '@/services/remoteProvider';

export interface ContextTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  hasImage?: boolean;
}

export interface CannonballResult {
  summaryBlock: string | null;
  keptMessages: ContextTurn[];
  compressedCount: number;
  droppedCount: number;
  estimatedTokens: number;
}

export interface PromptBudgetEstimate {
  totalTokens: number;
  limitTokens: number;
  fillRatio: number;
  status: 'ok' | 'high' | 'overflow';
  compressedCount: number;
  breakdown: {
    system: number;
    memory: number;
    rag: number;
    history: number;
    draft: number;
  };
}

const CHARS_PER_TOKEN = 3.8;
const IMAGE_TOKEN_OVERHEAD = 280;

export function estimateTokenCount(text: string | null | undefined): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}

export function estimateTurnTokens(turn: ContextTurn): number {
  const base = estimateTokenCount(turn.content) + 4;
  return turn.hasImage ? base + IMAGE_TOKEN_OVERHEAD : base;
}

export function resolveContextWindowLimit(
  executionMode: ExecutionMode,
  totalRamBytes: number | null,
  remoteProviderId?: RemoteProviderId,
  modelName?: string
): number {
  if (executionMode === 'local') {
    return computeInferenceProfile(totalRamBytes).nCtx;
  }

  const lower = (modelName ?? '').toLowerCase();
  if (remoteProviderId === 'gemini') return 128_000;
  if (remoteProviderId === 'anthropic') return 100_000;
  if (remoteProviderId === 'openai') {
    return lower.includes('gpt-4.1') || lower.includes('4o') || lower.includes('o4')
      ? 64_000
      : 32_000;
  }
  if (remoteProviderId === 'deepseek') return 64_000;
  if (remoteProviderId === 'xai') return 64_000;
  if (remoteProviderId === 'groq') return 32_000;
  if (remoteProviderId === 'ollama') return 8_192;
  return 32_000;
}

function summarizeTurnLine(turn: ContextTurn, maxChars = 150): string {
  const compact = turn.content.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  const tag = turn.role === 'user' ? 'User' : 'Assistant';
  const snippet = compact.length > maxChars ? `${compact.slice(0, maxChars - 1)}…` : compact;
  return `- ${tag}: ${snippet}`;
}

/**
 * Cannonball context compressor:
 * Keeps the most recent turns verbatim while compressing older turns into a
 * tight extractive summary block so local small-context models never overflow.
 */
export function compressHistoryCannonball(
  history: ContextTurn[],
  targetHistoryTokenBudget: number,
  recentKeepCount = 4
): CannonballResult {
  if (history.length === 0 || targetHistoryTokenBudget <= 0) {
    return {
      summaryBlock: null,
      keptMessages: [],
      compressedCount: history.length,
      droppedCount: 0,
      estimatedTokens: 0,
    };
  }

  const totalTokens = history.reduce((sum, item) => sum + estimateTurnTokens(item), 0);
  if (totalTokens <= targetHistoryTokenBudget) {
    return {
      summaryBlock: null,
      keptMessages: history,
      compressedCount: 0,
      droppedCount: 0,
      estimatedTokens: totalTokens,
    };
  }

  // Reserve ~30% of history budget for summary when older turns must be compacted
  const summaryBudget = Math.min(320, Math.max(80, Math.floor(targetHistoryTokenBudget * 0.3)));
  const recentBudget = Math.max(64, targetHistoryTokenBudget - summaryBudget);

  const keptReversed: ContextTurn[] = [];
  let recentUsed = 0;
  const minStartIdx = Math.max(0, history.length - recentKeepCount);

  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    const cost = estimateTurnTokens(turn);
    if (keptReversed.length === 0) {
      // Always keep at least the latest turn (trimmed if single turn exceeds full budget)
      if (cost <= targetHistoryTokenBudget) {
        keptReversed.push(turn);
        recentUsed += cost;
      } else {
        const maxChars = Math.max(120, Math.floor((targetHistoryTokenBudget - 12) * CHARS_PER_TOKEN));
        const trimmedTurn: ContextTurn = {
          ...turn,
          content: `${turn.content.slice(0, maxChars)}… [trimmed to fit context window]`,
        };
        keptReversed.push(trimmedTurn);
        recentUsed += estimateTurnTokens(trimmedTurn);
      }
      continue;
    }

    if (i < minStartIdx && recentUsed + cost > recentBudget) {
      break;
    }
    if (recentUsed + cost > targetHistoryTokenBudget) {
      break;
    }
    keptReversed.push(turn);
    recentUsed += cost;
  }

  const keptMessages = keptReversed.reverse();
  const olderCount = history.length - keptMessages.length;
  if (olderCount <= 0) {
    return {
      summaryBlock: null,
      keptMessages,
      compressedCount: 0,
      droppedCount: 0,
      estimatedTokens: recentUsed,
    };
  }

  const olderTurns = history.slice(0, olderCount);
  const summaryLines: string[] = [];
  const summaryCharLimit = Math.max(180, Math.floor(summaryBudget * CHARS_PER_TOKEN));
  let usedChars = 64;
  let summarized = 0;

  // Walk newest-to-oldest within the older segment so fresher context survives
  for (let i = olderTurns.length - 1; i >= 0; i--) {
    const line = summarizeTurnLine(olderTurns[i]);
    if (!line) continue;
    if (usedChars + line.length + 1 > summaryCharLimit) {
      continue;
    }
    summaryLines.unshift(line);
    usedChars += line.length + 1;
    summarized += 1;
  }

  const summaryBlock =
    summaryLines.length > 0
      ? `[Conversation Summary — ${summarized} of ${olderCount} earlier turns]\n${summaryLines.join('\n')}`
      : null;

  const summaryTokens = estimateTokenCount(summaryBlock);
  return {
    summaryBlock,
    keptMessages,
    compressedCount: summarized,
    droppedCount: Math.max(0, olderCount - summarized),
    estimatedTokens: recentUsed + summaryTokens,
  };
}

export function estimatePromptBudget(params: {
  systemPrompt: string;
  memoriesBlock: string;
  ragContext: string;
  history: ContextTurn[];
  pendingDraft?: string;
  limitTokens: number;
  historyWindow?: number;
}): PromptBudgetEstimate {
  const system = estimateTokenCount(params.systemPrompt);
  const memory = estimateTokenCount(params.memoriesBlock);
  const rag = estimateTokenCount(params.ragContext);
  const draft = estimateTokenCount(params.pendingDraft);

  const windowed = params.historyWindow
    ? params.history.slice(-params.historyWindow)
    : params.history;

  const fixedOverhead = system + memory + rag + draft + 64;
  const remainingForHistory = Math.max(120, Math.floor(params.limitTokens * 0.85) - fixedOverhead);
  const compressed = compressHistoryCannonball(windowed, remainingForHistory, 6);

  const history = compressed.estimatedTokens;
  const totalTokens = system + memory + rag + history + draft;
  const fillRatio = params.limitTokens > 0 ? totalTokens / params.limitTokens : 0;

  return {
    totalTokens,
    limitTokens: params.limitTokens,
    fillRatio: Number(fillRatio.toFixed(3)),
    status: fillRatio >= 0.92 ? 'overflow' : fillRatio >= 0.72 ? 'high' : 'ok',
    compressedCount: compressed.compressedCount + compressed.droppedCount,
    breakdown: {
      system,
      memory,
      rag,
      history,
      draft,
    },
  };
}
