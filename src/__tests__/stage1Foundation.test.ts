import { isPrivateLanHost, normalizeOpenAiBaseUrl } from '@/services/remoteProvider';
import {
  deleteProviderApiKey,
  getProviderApiKey,
  hydrateAndMigrateRemoteSecrets,
  setProviderApiKey,
  stripApiKeyFromConfig,
} from '@/services/secureSecrets';
import { sanitizeForSpeech } from '@/services/speechService';

describe('Stage 1 Foundation: Security, LAN URLs & Native Speech Sanitizer', () => {
  it('sanitizes <think> blocks, fenced code, markdown, and URLs for native TTS', () => {
    const raw = [
      '<think>internal chain of thought</think>',
      '# Heading Title',
      'Check **this link** at [OpenAI](https://openai.com) or https://example.com/path.',
      '```ts\nconst x = 1;\n```',
      '> Quoted line with `inlineCode` and _italic_.',
    ].join('\n');

    const spoken = sanitizeForSpeech(raw);
    expect(spoken).not.toContain('internal chain of thought');
    expect(spoken).not.toContain('const x = 1');
    expect(spoken).not.toContain('https://');
    expect(spoken).toContain('Heading Title');
    expect(spoken).toContain('this link');
    expect(spoken).toContain('OpenAI');
    expect(spoken).toContain('code snippet.');
    expect(spoken).toContain('inlineCode');
    expect(spoken).toContain('italic.');
  });

  it('allows http:// strictly for private LAN hosts and enforces https:// for public endpoints', () => {
    expect(isPrivateLanHost('localhost')).toBe(true);
    expect(isPrivateLanHost('127.0.0.1')).toBe(true);
    expect(isPrivateLanHost('192.168.1.42')).toBe(true);
    expect(isPrivateLanHost('10.0.0.5')).toBe(true);
    expect(isPrivateLanHost('172.16.4.12')).toBe(true);
    expect(isPrivateLanHost('macbook.local')).toBe(true);
    expect(isPrivateLanHost('api.openai.com')).toBe(false);

    expect(normalizeOpenAiBaseUrl('http://192.168.1.42:11434')).toBe('http://192.168.1.42:11434/v1');
    expect(normalizeOpenAiBaseUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1');
    expect(() => normalizeOpenAiBaseUrl('http://api.openai.com/v1')).toThrow(/https:\/\//i);
  });

  it('migrates legacy plaintext API keys into SecureStore and strips them from SQLite JSON', async () => {
    await deleteProviderApiKey('openai');
    await setProviderApiKey('groq', 'gsk_existing');

    const res = await hydrateAndMigrateRemoteSecrets(
      {
        providerId: 'openai',
        label: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        modelName: 'gpt-4o-mini',
        apiKey: 'sk-legacy-secret',
      },
      {
        groq: {
          providerId: 'groq',
          label: 'Groq',
          baseUrl: 'https://api.groq.com/openai/v1',
          modelName: 'llama-3.3-70b-versatile',
          apiKey: '',
        },
      }
    );

    expect(res.migratedLegacySecrets).toBe(true);
    expect(await getProviderApiKey('openai')).toBe('sk-legacy-secret');
    expect(res.activeConfig?.apiKey).toBe('sk-legacy-secret');
    expect(res.configsMap.groq?.apiKey).toBe('gsk_existing');

    const sanitized = stripApiKeyFromConfig(res.activeConfig!);
    expect(sanitized.apiKey).toBe('');
  });
});
