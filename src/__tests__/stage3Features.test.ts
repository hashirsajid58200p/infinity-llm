import { Platform } from 'react-native';

import { MODEL_CATALOG } from '@/constants/models';
import {
  addMessage,
  createConversation,
  DEFAULT_WORKSPACE_ID,
  initDatabase,
  updateMessageContinuation,
} from '@/db/database';
import { getBiometricStatus } from '@/services/biometricLock';
import {
  compressHistoryCannonball,
  estimatePromptBudget,
  resolveContextWindowLimit,
} from '@/services/contextCompressor';
import { formatConversationAsHtml } from '@/services/exportService';
import { resolveRoutedTarget } from '@/services/modelRouter';
import {
  buildRagSystemContext,
  extractHistoryCitationHints,
  retrieveTopChunks,
  type StoredChunkRow,
} from '@/services/rag/vectorSearch';
import {
  DEFAULT_REMOTE_CONFIG,
  parseSseContentExtended,
  PROVIDER_PRESETS,
} from '@/services/remoteProvider';

describe('Stage 3 Features: Cannonball, Hybrid RAG, SSE Reasoning, Auto-Router & Export', () => {
  const originalOs = Platform.OS;

  beforeAll(async () => {
    (Platform as { OS: string }).OS = 'web';
    await initDatabase();
  });

  afterAll(() => {
    (Platform as { OS: string }).OS = originalOs;
  });

  it('compresses long chat history via Cannonball while preserving recent turns verbatim', () => {
    const history = Array.from({ length: 12 }, (_, idx) => ({
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx + 1}: ` + 'Detailed technical discussion about vector indexing and caching. '.repeat(6),
    }));

    const compressed = compressHistoryCannonball(history, 420, 4);
    expect(compressed.keptMessages.length).toBeLessThan(history.length);
    expect(compressed.keptMessages.at(-1)?.content).toContain('Turn 12');
    expect(compressed.summaryBlock).toContain('[Conversation Summary');
    expect(compressed.compressedCount).toBeGreaterThan(0);

    const budget = estimatePromptBudget({
      systemPrompt: 'You are concise.',
      memoriesBlock: '',
      ragContext: '',
      history,
      pendingDraft: 'What next?',
      limitTokens: resolveContextWindowLimit('local', 4 * 1024 ** 3),
    });
    expect(budget.limitTokens).toBe(1024);
    expect(budget.totalTokens).toBeLessThanOrEqual(1024);
  });

  it('combines BM25, cosine similarity, pinned boost, history hints, and char budget guard in RAG', () => {
    const chunks: StoredChunkRow[] = [
      {
        id: 'c1',
        document_id: 'doc-pinned',
        filename: 'roadmap.md',
        chunk_index: 0,
        content: 'Kubernetes horizontal pod autoscaler configuration and CPU thresholds.',
        embedding_json: JSON.stringify([0.9, 0.1, 0]),
      },
      {
        id: 'c2',
        document_id: 'doc-unpinned',
        filename: 'notes.md',
        chunk_index: 0,
        content: 'Kubernetes cluster ingress annotations and TLS certificates.',
        embedding_json: JSON.stringify([0.85, 0.15, 0]),
      },
    ];

    const hints = extractHistoryCitationHints([
      { role: 'user', content: 'Check Kubernetes autoscaler thresholds in roadmap' },
    ]);
    expect(hints).toContain('kubernetes');

    const citations = retrieveTopChunks('thresholds', chunks, [0.88, 0.12, 0], 2, 0.1, {
      pinnedDocIds: new Set(['doc-pinned']),
      historyHints: hints,
    });
    expect(citations[0].documentId).toBe('doc-pinned');
    expect(citations[0].score).toBeGreaterThan(citations[1].score);

    const bounded = buildRagSystemContext(chunks, citations, 'query', 190);
    expect(bounded).toContain('STRICT QUERY MODE');
    expect(bounded).not.toContain('[2]');
  });

  it('exposes 13+ provider presets and parses OpenAI reasoning_content + Anthropic thinking_delta + truncation', () => {
    expect(PROVIDER_PRESETS.length).toBeGreaterThanOrEqual(14);
    const ids = new Set(PROVIDER_PRESETS.map((p) => p.id));
    expect(ids.has('mistral')).toBe(true);
    expect(ids.has('xai')).toBe(true);
    expect(ids.has('perplexity')).toBe(true);

    const ssePayload = [
      'data: {"choices":[{"delta":{"reasoning_content":"Step 1: inspect AST."}}]}',
      'data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":" Checking types."}}',
      'data: {"choices":[{"delta":{"content":"Done"},"finish_reason":"length"}]}',
      'data: [DONE]',
    ].join('\n');

    const parsed = parseSseContentExtended(ssePayload);
    expect(parsed.reasoningTokens).toEqual(['Step 1: inspect AST.', ' Checking types.']);
    expect(parsed.tokens).toEqual(['Done']);
    expect(parsed.isTruncated).toBe(true);
    expect(parsed.done).toBe(true);
  });

  it('auto-routes image turns from non-vision local model to configured Vision cloud provider', () => {
    const decision = resolveRoutedTarget({
      query: 'Read text from this screenshot',
      hasImage: true,
      executionMode: 'local',
      remoteConfig: DEFAULT_REMOTE_CONFIG,
      remoteConfigsByProvider: {
        gemini: {
          providerId: 'gemini',
          label: 'Google Gemini',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          modelName: 'gemini-2.5-flash',
          apiKey: 'AIza-test-key',
        },
      },
      loadedModelId: 'qwen-2.5-1.5b-q4',
      localSupportsVision: false,
      autoRoutingEnabled: true,
    });

    expect(decision.executionMode).toBe('remote');
    expect(decision.remoteConfig.providerId).toBe('gemini');
    expect(decision.routedNote).toBe('Auto -> Gemini (Vision)');
  });

  it('includes local Vision mmproj catalog spec, continuation persistence, HTML export, and biometric guard', async () => {
    const visionModel = MODEL_CATALOG.find((m) => m.supportsVision && m.mmprojDownloadUrl);
    expect(visionModel).toBeDefined();
    expect(visionModel?.mmprojFilename).toContain('mmproj');

    const conv = await createConversation('Export Test', 'smolvlm-500m-q8', DEFAULT_WORKSPACE_ID);
    const assistant = await addMessage(
      conv.id,
      'assistant',
      'First half <script>alert(1)</script>',
      'smolvlm-500m-q8',
      18.2,
      undefined,
      800,
      null,
      null,
      { isTruncated: true, routedNote: 'Auto -> Gemini (Vision)' }
    );
    expect(assistant.is_truncated).toBe(1);

    await updateMessageContinuation(
      assistant.id,
      'First half <script>alert(1)</script>\n\nSecond half complete.',
      false,
      42
    );
    expect(assistant.is_truncated).toBe(0);

    const html = formatConversationAsHtml(conv, [assistant], 'Research');
    expect(html).toContain('Export Test');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');

    const bio = await getBiometricStatus();
    expect(bio.available).toBe(false);
  });
});
