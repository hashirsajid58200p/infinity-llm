export interface ParsedThinkResult {
  thinking: string;
  content: string;
  isThinkingInFlight: boolean;
}

export type MessageSegment =
  | { type: 'text'; content: string }
  | { type: 'code'; lang: string; code: string };

/**
 * Separates `<think>...</think>` reasoning traces (including incomplete in-flight tags
 * while streaming) from visible assistant response text.
 */
export function parseThinkBlocks(rawText: string): ParsedThinkResult {
  if (!rawText) {
    return { thinking: '', content: '', isThinkingInFlight: false };
  }

  const thinkChunks: string[] = [];
  let remaining = rawText;
  let isThinkingInFlight = false;

  // Extract all closed <think>...</think> blocks
  remaining = remaining.replace(/<think>([\s\S]*?)<\/think>/gi, (_match, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed) thinkChunks.push(trimmed);
    return '';
  });

  // Check for an unclosed <think> block during active token streaming
  const openIdx = remaining.toLowerCase().indexOf('<think>');
  if (openIdx !== -1) {
    isThinkingInFlight = true;
    const partialThink = remaining.slice(openIdx + '<think>'.length).trim();
    if (partialThink) thinkChunks.push(partialThink);
    remaining = remaining.slice(0, openIdx);
  }

  return {
    thinking: thinkChunks.join('\n\n'),
    content: remaining.trim(),
    isThinkingInFlight,
  };
}

/**
 * Splits markdown content into prose segments and fenced code blocks,
 * including unclosed code fences while tokens are still streaming.
 */
export function parseMessageSegments(text: string): MessageSegment[] {
  if (!text) return [];

  const segments: MessageSegment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const prose = text.slice(lastIndex, match.index).trim();
      if (prose) segments.push({ type: 'text', content: prose });
    }
    const lang = match[1]?.trim() || 'text';
    const code = match[2].replace(/\n$/, '');
    segments.push({ type: 'code', lang, code });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const tailRaw = text.slice(lastIndex);
    const openFenceMatch = /(?:^|\n)```([a-zA-Z0-9_-]*)\n([\s\S]*)$/.exec(tailRaw);
    if (openFenceMatch) {
      const fenceIdx =
        openFenceMatch.index + (openFenceMatch[0].startsWith('\n') ? 1 : 0);
      if (fenceIdx > 0) {
        const before = tailRaw.slice(0, fenceIdx).trim();
        if (before) segments.push({ type: 'text', content: before });
      }
      segments.push({
        type: 'code',
        lang: openFenceMatch[1]?.trim() || 'text',
        code: openFenceMatch[2].replace(/\n$/, ''),
      });
    } else {
      const tail = tailRaw.trim();
      if (tail) segments.push({ type: 'text', content: tail });
    }
  }

  return segments;
}

export function splitThinkingSteps(thinking: string): string[] {
  if (!thinking) return [];
  return thinking
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-8);
}
