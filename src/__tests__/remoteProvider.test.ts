import {
  getProviderPreset,
  normalizeOpenAiBaseUrl,
  parseSseContentLines,
  PROVIDER_PRESETS,
  remoteProvider,
} from '@/services/remoteProvider';

describe('Providers: OpenAI-Compatible & Anthropic', () => {
  it('exposes presets for local, cloud, and LAN providers', () => {
    const ids = PROVIDER_PRESETS.map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'local',
        'openai',
        'anthropic',
        'gemini',
        'groq',
        'openrouter',
        'deepseek',
        'ollama',
        'custom',
      ])
    );
    expect(getProviderPreset('openai').requiresApiKey).toBe(true);
    expect(getProviderPreset('ollama').allowsCustomBaseUrl).toBe(true);
    expect(getProviderPreset('local').requiresApiKey).toBe(false);
  });

  it('normalizes Ollama, LM Studio, and custom OpenAI-compatible URLs', () => {
    expect(normalizeOpenAiBaseUrl('http://192.168.1.25:11434')).toBe('http://192.168.1.25:11434/v1');
    expect(normalizeOpenAiBaseUrl('http://192.168.1.25:1234/v1/')).toBe('http://192.168.1.25:1234/v1');
    expect(() => normalizeOpenAiBaseUrl('ftp://192.168.1.25:11434')).toThrow();
    expect(() => normalizeOpenAiBaseUrl('not-a-url')).toThrow();
  });

  it('parses OpenAI and Anthropic SSE delta token lines cleanly', () => {
    const openaiSse = [
      'data: {"choices":[{"delta":{"content":"Hello "}}]}',
      'data: {"choices":[{"delta":{"content":"LAN!"}}]}',
      'data: [DONE]',
    ].join('\n');

    expect(parseSseContentLines(openaiSse)).toEqual({
      tokens: ['Hello ', 'LAN!'],
      done: true,
    });

    const anthropicSse = [
      'event: content_block_delta',
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi "}}',
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Claude"}}',
      'data: {"type":"message_stop"}',
    ].join('\n');

    expect(parseSseContentLines(anthropicSse)).toEqual({
      tokens: ['Hi ', 'Claude'],
      done: true,
    });
  });

  it('fetches available remote models via /v1/models', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ id: 'llama3.3:70b' }, { id: 'qwen2.5-coder:32b' }] }),
    }) as unknown as typeof fetch;

    try {
      const models = await remoteProvider.fetchModels('http://192.168.1.20:11434');
      expect(models).toEqual(['llama3.3:70b', 'qwen2.5-coder:32b']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
