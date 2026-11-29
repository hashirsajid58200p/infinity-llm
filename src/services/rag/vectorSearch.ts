export interface StoredChunkRow {
  id: string;
  document_id: string;
  filename: string;
  chunk_index: number;
  content: string;
  embedding_json: string | null;
}

export interface RagCitation {
  documentId: string;
  filename: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'but',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'this',
  'that',
  'it',
  'as',
  'by',
  'from',
  'what',
  'how',
  'why',
  'when',
  'where',
  'who',
]);

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

export function serializeEmbedding(vec: number[] | null): string | null {
  if (!vec || vec.length === 0) return null;
  return JSON.stringify(vec.map((n) => Number(n.toFixed(5))));
}

export function deserializeEmbedding(raw: string | null): number[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function tokenizeLexical(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Zero-download fallback similarity when no GGUF embedding model is installed yet.
 */
export function lexicalSimilarityScore(query: string, chunkText: string): number {
  const qTokens = tokenizeLexical(query);
  if (qTokens.length === 0) return 0;
  const cTokens = tokenizeLexical(chunkText);
  if (cTokens.length === 0) return 0;

  const cFreq = new Map<string, number>();
  for (const tok of cTokens) {
    cFreq.set(tok, (cFreq.get(tok) ?? 0) + 1);
  }

  let matchedWeight = 0;
  const uniqueQ = new Set(qTokens);
  for (const term of uniqueQ) {
    const freq = cFreq.get(term) ?? 0;
    if (freq > 0) {
      matchedWeight += 1 + Math.log1p(freq);
    }
  }

  return matchedWeight / (uniqueQ.size + Math.log1p(cTokens.length) * 0.25);
}

export function retrieveTopChunks(
  query: string,
  chunks: StoredChunkRow[],
  queryEmbedding: number[] | null,
  topK = 4,
  minScore = 0.05
): RagCitation[] {
  if (!query.trim() || chunks.length === 0) return [];

  const scored = chunks
    .map((chunk) => {
      const chunkVec = queryEmbedding ? deserializeEmbedding(chunk.embedding_json) : null;
      const score =
        queryEmbedding && chunkVec && chunkVec.length === queryEmbedding.length
          ? cosineSimilarity(queryEmbedding, chunkVec)
          : lexicalSimilarityScore(query, chunk.content);

      const cleanExcerpt = chunk.content.replace(/^\[Source:[^\]]+\]\n?/, '').trim();
      return {
        documentId: chunk.document_id,
        filename: chunk.filename,
        chunkIndex: chunk.chunk_index,
        score: Number(score.toFixed(3)),
        excerpt: cleanExcerpt.length > 220 ? `${cleanExcerpt.slice(0, 220)}...` : cleanExcerpt,
        fullContent: chunk.content,
      };
    })
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map(({ fullContent: _fc, ...citation }) => citation);
}

export function buildRagSystemContext(
  chunks: StoredChunkRow[],
  citations: RagCitation[],
  mode: 'chat' | 'query' = 'chat'
): string {
  if (citations.length === 0) return '';

  const lookup = new Map<string, string>();
  for (const c of chunks) {
    lookup.set(`${c.document_id}:${c.chunk_index}`, c.content);
  }

  const contextBlocks = citations
    .map((cit, idx) => {
      const full = lookup.get(`${cit.documentId}:${cit.chunkIndex}`) ?? cit.excerpt;
      return `[${idx + 1}] ${full}`;
    })
    .join('\n\n');

  const instruction =
    mode === 'query'
      ? 'STRICT QUERY MODE: Answer ONLY using the local workspace document excerpts below. Cite sources inline like [1]. If the answer is not explicitly supported by the excerpts, state that the documents do not contain that information.'
      : 'Use the following local workspace document excerpts to answer accurately. Cite sources inline like [1] when using them. If the answer is not in the excerpts, say so honestly.';

  return [instruction, '', contextBlocks].join('\n');
}
