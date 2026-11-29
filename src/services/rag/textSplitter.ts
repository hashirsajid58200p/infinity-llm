export interface TextChunk {
  index: number;
  content: string;
  rawText: string;
}

export interface SplitOptions {
  chunkSize?: number;
  chunkOverlap?: number;
  sourceName?: string;
}

/**
 * Splits a document into overlapping chunks (adapted from AnythingLLM's TextSplitter)
 * and prepends a concise source header for grounded local citations.
 */
export function splitTextIntoChunks(text: string, options: SplitOptions = {}): TextChunk[] {
  const chunkSize = Math.max(150, options.chunkSize ?? 700);
  const chunkOverlap = Math.min(Math.max(0, options.chunkOverlap ?? 100), Math.floor(chunkSize / 2));
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  if (!normalized) return [];

  const rawChunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      // Prefer breaking on paragraph, sentence, or whitespace boundaries.
      const windowSlice = normalized.slice(start, end);
      const minBreak = Math.floor(chunkSize * 0.55);
      const paraBreak = windowSlice.lastIndexOf('\n\n');
      const lineBreak = windowSlice.lastIndexOf('\n');
      const sentenceBreak = Math.max(
        windowSlice.lastIndexOf('. '),
        windowSlice.lastIndexOf('? '),
        windowSlice.lastIndexOf('! ')
      );
      const spaceBreak = windowSlice.lastIndexOf(' ');

      if (paraBreak >= minBreak) {
        end = start + paraBreak + 2;
      } else if (sentenceBreak >= minBreak) {
        end = start + sentenceBreak + 2;
      } else if (lineBreak >= minBreak) {
        end = start + lineBreak + 1;
      } else if (spaceBreak >= minBreak) {
        end = start + spaceBreak + 1;
      }
    }

    const piece = normalized.slice(start, end).trim();
    if (piece) {
      rawChunks.push(piece);
    }

    if (end >= normalized.length) break;
    const nextStart = end - chunkOverlap;
    start = nextStart > start ? nextStart : end;
  }

  const total = rawChunks.length;
  return rawChunks.map((raw, idx) => {
    const header = options.sourceName
      ? `[Source: ${options.sourceName} | Chunk ${idx + 1}/${total}]\n`
      : '';
    return {
      index: idx,
      rawText: raw,
      content: `${header}${raw}`,
    };
  });
}
