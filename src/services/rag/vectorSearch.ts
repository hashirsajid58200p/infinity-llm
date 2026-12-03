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

export interface RetrieveChunksOptions {
  pinnedDocIds?: Set<string> | string[];
  historyHints?: string[];
  minScore?: number;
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
 * Legacy single-chunk lexical score preserved for deterministic similarity tests.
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

/**
 * Computes BM25 corpus scores normalized into [0, 1] across candidate chunks.
 */
export function computeBm25Scores(query: string, chunks: StoredChunkRow[]): Map<string, number> {
  const scores = new Map<string, number>();
  const qTerms = Array.from(new Set(tokenizeLexical(query)));
  if (qTerms.length === 0 || chunks.length === 0) return scores;

  const k1 = 1.5;
  const b = 0.75;
  const tokenizedDocs = chunks.map((chunk) => {
    const tokens = tokenizeLexical(chunk.content);
    const freq = new Map<string, number>();
    for (const tok of tokens) {
      freq.set(tok, (freq.get(tok) ?? 0) + 1);
    }
    return { id: chunk.id, length: Math.max(1, tokens.length), freq };
  });

  const avgDl =
    tokenizedDocs.reduce((sum, doc) => sum + doc.length, 0) / Math.max(1, tokenizedDocs.length);

  // Document frequency per query term
  const df = new Map<string, number>();
  for (const term of qTerms) {
    let count = 0;
    for (const doc of tokenizedDocs) {
      if ((doc.freq.get(term) ?? 0) > 0) count += 1;
    }
    df.set(term, count);
  }

  let maxRaw = 0;
  const rawScores = new Map<string, number>();
  const N = tokenizedDocs.length;

  for (const doc of tokenizedDocs) {
    let raw = 0;
    for (const term of qTerms) {
      const tf = doc.freq.get(term) ?? 0;
      if (tf === 0) continue;
      const docFreq = df.get(term) ?? 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const tfNorm = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / avgDl));
      raw += idf * tfNorm;
    }
    rawScores.set(doc.id, raw);
    if (raw > maxRaw) maxRaw = raw;
  }

  for (const [id, raw] of rawScores.entries()) {
    // Blend corpus-normalized BM25 with baseline overlap so single-doc queries stay well-scaled
    const normalized = maxRaw > 0 ? raw / maxRaw : 0;
    scores.set(id, normalized);
  }
  return scores;
}

/**
 * Extracts key terms from recent chat turns to backfill vague follow-up queries
 * ("explain section 2", "what else did it say?").
 */
export function extractHistoryCitationHints(
  recentMessages: { role: string; content: string }[],
  maxTerms = 6
): string[] {
  const recentUsers = recentMessages
    .filter((m) => m.role === 'user')
    .slice(-2)
    .map((m) => m.content)
    .join(' ');
  const tokens = tokenizeLexical(recentUsers);
  const unique = Array.from(new Set(tokens));
  return unique.slice(-maxTerms);
}

/**
 * Hybrid BM25 + dense cosine retrieval with pinned-document priority and
 * optional history backfill terms for ambiguous follow-up prompts.
 */
export function retrieveTopChunks(
  query: string,
  chunks: StoredChunkRow[],
  queryEmbedding: number[] | null,
  topK = 4,
  minScore = 0.05,
  options?: RetrieveChunksOptions
): RagCitation[] {
  if (!query.trim() || chunks.length === 0) return [];

  const pinnedSet = options?.pinnedDocIds
    ? options.pinnedDocIds instanceof Set
      ? options.pinnedDocIds
      : new Set(options.pinnedDocIds)
    : new Set<string>();

  const augmentedQuery =
    options?.historyHints && options.historyHints.length > 0 && tokenizeLexical(query).length <= 4
      ? `${query} ${options.historyHints.join(' ')}`
      : query;

  const bm25Map = computeBm25Scores(augmentedQuery, chunks);
  const effectiveMin = options?.minScore ?? minScore;

  const scored = chunks
    .map((chunk) => {
      const chunkVec = queryEmbedding ? deserializeEmbedding(chunk.embedding_json) : null;
      const bm25Norm = bm25Map.get(chunk.id) ?? 0;
      const lexicalFallback = lexicalSimilarityScore(augmentedQuery, chunk.content);
      const bm25Blended = Math.max(bm25Norm * 0.85, lexicalFallback);

      let baseScore: number;
      if (queryEmbedding && chunkVec && chunkVec.length === queryEmbedding.length) {
        const cosine = Math.max(0, cosineSimilarity(queryEmbedding, chunkVec));
        baseScore = cosine + (1 - cosine) * bm25Blended * 0.35;
      } else {
        baseScore = bm25Blended;
      }

      const pinBoost = pinnedSet.has(chunk.document_id) ? 0.18 : 0;
      const finalScore = baseScore + pinBoost;

      const cleanExcerpt = chunk.content.replace(/^\[Source:[^\]]+\]\n?/, '').trim();
      return {
        documentId: chunk.document_id,
        filename: chunk.filename,
        chunkIndex: chunk.chunk_index,
        score: Number(finalScore.toFixed(3)),
        excerpt: cleanExcerpt.length > 220 ? `${cleanExcerpt.slice(0, 220)}...` : cleanExcerpt,
      };
    })
    .filter((item) => item.score >= effectiveMin)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored;
}

export function buildRagSystemContext(
  chunks: StoredChunkRow[],
  citations: RagCitation[],
  mode: 'chat' | 'query' = 'chat',
  maxContextChars = 4800
): string {
  if (citations.length === 0) return '';

  const lookup = new Map<string, string>();
  for (const c of chunks) {
    lookup.set(`${c.document_id}:${c.chunk_index}`, c.content);
  }

  const instruction =
    mode === 'query'
      ? 'STRICT QUERY MODE: Answer ONLY using the local workspace document excerpts below. Cite sources inline like [1]. If the answer is not explicitly supported by the excerpts, state that the documents do not contain that information.'
      : 'Use the following local workspace document excerpts to answer accurately. Cite sources inline like [1] when using them. If the answer is not in the excerpts, say so honestly.';

  const selectedBlocks: string[] = [];
  let charBudget = instruction.length + 2;

  for (let idx = 0; idx < citations.length; idx++) {
    const cit = citations[idx];
    const full = lookup.get(`${cit.documentId}:${cit.chunkIndex}`) ?? cit.excerpt;
    const block = `[${idx + 1}] ${full}`;
    if (selectedBlocks.length > 0 && charBudget + block.length + 2 > maxContextChars) {
      break;
    }
    const cappedBlock =
      block.length > maxContextChars ? `${block.slice(0, maxContextChars - 3)}...` : block;
    selectedBlocks.push(cappedBlock);
    charBudget += cappedBlock.length + 2;
  }

  return [instruction, '', ...selectedBlocks].join('\n\n');
}
