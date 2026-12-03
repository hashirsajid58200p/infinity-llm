import { Platform } from 'react-native';

import {
  compressHistoryCannonball,
  estimatePromptBudget,
  resolveContextWindowLimit,
} from '@/services/contextCompressor';
import { formatConversationAsHtml } from '@/services/exportService';
import { searchHuggingFaceGguf } from '@/services/hfSearch';
import { extractTextFromHtml } from '@/services/rag/documentParser';
import { retrieveTopChunks, type StoredChunkRow } from '@/services/rag/vectorSearch';
import { normalizeOpenAiBaseUrl, remoteProvider } from '@/services/remoteProvider';

describe('Stage 7 QA & Security Hardening: Stress Tests, Timeouts & Input Guards', () => {
  it('retrieves accurate top chunks from a 500-chunk workspace under stress and survives corrupt embeddings', () => {
    const chunks: StoredChunkRow[] = Array.from({ length: 499 }, (_, i) => ({
      id: `noise-${i}`,
      document_id: `doc-${i % 10}`,
      filename: `archive-${i % 10}.txt`,
      chunk_index: i,
      content: `Routine operational telemetry entry number ${i} regarding standard background jobs.`,
      embedding_json: i % 5 === 0 ? '{corrupt_json' : '[0.01, 0.02, 0.99]',
    }));

    chunks.splice(247, 0, {
      id: 'needle-chunk',
      document_id: 'doc-secret',
      filename: 'keystore-spec.md',
      chunk_index: 0,
      content: 'Android Keystore AES-256-GCM encryption protects OpenAI and Anthropic bearer keys.',
      embedding_json: '[0.98, 0.15, 0.02]',
    });

    const t0 = Date.now();
    const hits = retrieveTopChunks(
      'How does Android Keystore AES encryption protect bearer keys?',
      chunks,
      [0.97, 0.18, 0.01],
      3,
      0.1
    );
    const elapsedMs = Date.now() - t0;

    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].documentId).toBe('doc-secret');
    expect(elapsedMs).toBeLessThan(1000);
  });

  it('compresses a 50-turn verbose conversation cleanly inside a strict 1024-token budget', () => {
    const turns = Array.from({ length: 50 }, (_, idx) => ({
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx + 1}: ` + 'Architecture analysis covering SQLite WAL, ProGuard R8, and GGUF mmap. '.repeat(4),
    }));

    const budget = estimatePromptBudget({
      systemPrompt: 'Respond concisely in Markdown.',
      memoriesBlock: 'User develops offline React Native apps.',
      ragContext: '[1] Local sqlite schema notes.',
      history: turns,
      pendingDraft: 'Summarize final state.',
      limitTokens: resolveContextWindowLimit('local', 4 * 1024 ** 3),
    });

    expect(budget.limitTokens).toBe(1024);
    expect(budget.totalTokens).toBeLessThanOrEqual(1024);
    expect(budget.compressedCount).toBeGreaterThan(20);

    const direct = compressHistoryCannonball(turns, 350, 4);
    expect(direct.keptMessages.at(-1)?.content).toContain('Turn 50');
    expect(direct.summaryBlock).toContain('[Conversation Summary');
  });

  it('enforces HTTPS for public hosts while strictly permitting RFC-1918 private LAN HTTP endpoints', () => {
    expect(normalizeOpenAiBaseUrl('http://192.168.1.42:11434')).toBe('http://192.168.1.42:11434/v1');
    expect(normalizeOpenAiBaseUrl('http://10.0.0.8:1234/v1')).toBe('http://10.0.0.8:1234/v1');
    expect(normalizeOpenAiBaseUrl('http://172.16.4.2:8000')).toBe('http://172.16.4.2:8000/v1');
    expect(normalizeOpenAiBaseUrl('http://localhost:11434')).toBe('http://localhost:11434/v1');
    expect(normalizeOpenAiBaseUrl('https://api.perplexity.ai')).toBe('https://api.perplexity.ai');

    // Public IPs and outside-RFC1918 172.32.x.x MUST reject plaintext HTTP
    expect(() => normalizeOpenAiBaseUrl('http://172.32.0.5:8000')).toThrow(/https:\/\//i);
    expect(() => normalizeOpenAiBaseUrl('http://8.8.8.8:8000')).toThrow(/https:\/\//i);
    expect(() => normalizeOpenAiBaseUrl('http://api.openai.com/v1')).toThrow(/https:\/\//i);
    expect(() => normalizeOpenAiBaseUrl('javascript:alert(1)')).toThrow();
    expect(() => normalizeOpenAiBaseUrl('file:///etc/passwd')).toThrow();
  });

  it('neutralizes XSS payloads in HTML export and webpage extraction', () => {
    const html = formatConversationAsHtml(
      {
        id: 'conv_xss',
        workspace_id: 'ws_1',
        title: 'Test <img src=x onerror=alert(1)>',
        model_id: 'gpt-4o',
        created_at: 1,
        updated_at: 1,
      },
      [
        {
          id: 'm1',
          conversation_id: 'conv_xss',
          role: 'assistant',
          content: 'Check `<script>evil()</script>` & "quotes"',
          model_id: 'gpt-4o',
          tokens_per_sec: null,
          duration_ms: null,
          created_at: 1,
        },
      ],
      'Ops & Security <svg onload=alert(1)>'
    );

    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>evil()');
    expect(html).not.toContain('<svg onload');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&quot;quotes&quot;');

    const extracted = extractTextFromHtml(
      '<html><head><title>Guide</title><script>stealCookies()</script><style>body{}</style></head><body><p>Hello RAG world</p></body></html>'
    );
    expect(extracted.title).toBe('Guide');
    expect(extracted.text).toBe('Hello RAG world');
  });

  it('surfaces clean timeout messages when LAN endpoints or Hugging Face abort', async () => {
    const originalFetch = globalThis.fetch;
    const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    globalThis.fetch = jest.fn().mockRejectedValue(abortErr) as unknown as typeof fetch;

    try {
      await expect(remoteProvider.fetchModels('http://192.168.1.99:11434')).rejects.toThrow(
        /Timed out reaching http:\/\/192\.168\.1\.99:11434\/v1/
      );
      await expect(searchHuggingFaceGguf('qwen')).rejects.toThrow(/timed out/i);
    } finally {
      globalThis.fetch = originalFetch;
    }

    expect(Platform.OS).toBe('android');
  });
});
