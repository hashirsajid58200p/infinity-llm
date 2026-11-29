import { zlibSync } from 'fflate';
import { splitTextIntoChunks } from '@/services/rag/textSplitter';
import {
  buildRagSystemContext,
  cosineSimilarity,
  deserializeEmbedding,
  retrieveTopChunks,
  serializeEmbedding,
  type StoredChunkRow,
} from '@/services/rag/vectorSearch';
import { extractReadablePdfText } from '@/services/rag/documentParser';

describe('Offline RAG Pipeline', () => {
  it('splits documents into overlapping chunks with source metadata', () => {
    const sample = Array.from({ length: 20 }, (_, i) => `Sentence ${i + 1} about local AI.`).join(' ');
    const chunks = splitTextIntoChunks(sample, {
      chunkSize: 160,
      chunkOverlap: 30,
      sourceName: 'notes.md',
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].content).toContain('[Source: notes.md | Chunk 1/');
    expect(chunks[1].rawText.length).toBeGreaterThan(0);
  });

  it('retrieves relevant chunks via dense vector cosine similarity', () => {
    const chunks: StoredChunkRow[] = [
      {
        id: 'c1',
        document_id: 'd1',
        filename: 'finance.txt',
        chunk_index: 0,
        content: '[Source: finance.txt | Chunk 1/1]\nQuarterly revenue grew by 25%.',
        embedding_json: serializeEmbedding([1, 0, 0]),
      },
      {
        id: 'c2',
        document_id: 'd2',
        filename: 'architecture.md',
        chunk_index: 0,
        content: '[Source: architecture.md | Chunk 1/1]\nLlama.cpp executes GGUF weights locally.',
        embedding_json: serializeEmbedding([0, 1, 0]),
      },
    ];

    const matches = retrieveTopChunks('How does local inference work?', chunks, [0.05, 0.99, 0], 1);
    expect(matches).toHaveLength(1);
    expect(matches[0].filename).toBe('architecture.md');
    expect(matches[0].score).toBeGreaterThan(0.9);

    const promptCtx = buildRagSystemContext(chunks, matches);
    expect(promptCtx).toContain('[1] [Source: architecture.md | Chunk 1/1]');
  });

  it('falls back to lexical similarity when no GGUF embedder is installed', () => {
    const chunks: StoredChunkRow[] = [
      {
        id: 'c1',
        document_id: 'd1',
        filename: 'cooking.txt',
        chunk_index: 0,
        content: 'Boil water and add pasta for 8 minutes.',
        embedding_json: null,
      },
      {
        id: 'c2',
        document_id: 'd2',
        filename: 'security.md',
        chunk_index: 0,
        content: 'All SQLite chats and GGUF models stay encrypted offline on device.',
        embedding_json: null,
      },
    ];

    const matches = retrieveTopChunks('Where are SQLite chats stored offline?', chunks, null, 2);
    expect(matches[0].filename).toBe('security.md');
  });

  it('serializes/deserializes embeddings and extracts ASCII PDF text operators', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(deserializeEmbedding(serializeEmbedding([0.123456, -0.5]))).toEqual([0.12346, -0.5]);

    const fakePdf = new TextEncoder().encode('%PDF-1.4\nBT (Infinity LLM Offline RAG Test) Tj ET');
    expect(extractReadablePdfText(fakePdf)).toContain('Infinity LLM Offline RAG Test');

    const compressedBody = zlibSync(
      new TextEncoder().encode('BT (Infinity LLM FlateDecode PDF Works) Tj ET')
    );
    const header = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Filter /FlateDecode >>\nstream\n');
    const footer = new TextEncoder().encode('\nendstream\nendobj');
    const flatePdf = new Uint8Array(header.length + compressedBody.length + footer.length);
    flatePdf.set(header, 0);
    flatePdf.set(compressedBody, header.length);
    flatePdf.set(footer, header.length + compressedBody.length);
    expect(extractReadablePdfText(flatePdf)).toContain('Infinity LLM FlateDecode PDF Works');
  });
});
