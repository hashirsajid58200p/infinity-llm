import type { GenerationResult } from '@/services/llmService';

export type RemoteContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface RemoteChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | RemoteContentPart[];
}

export type ExecutionMode = 'local' | 'remote';

export type RemoteProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'deepseek'
  | 'ollama'
  | 'custom';

export type ProviderId = 'local' | RemoteProviderId;

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  shortName: string;
  category: 'device' | 'cloud' | 'lan';
  description: string;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  allowsCustomBaseUrl: boolean;
  suggestedModels: string[];
  keyPlaceholder?: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'local',
    name: 'On-Device (Offline GGUF)',
    shortName: 'On-Device',
    category: 'device',
    description: 'Run open-weight GGUF models directly on your phone without internet.',
    defaultBaseUrl: '',
    requiresApiKey: false,
    allowsCustomBaseUrl: false,
    suggestedModels: [],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    category: 'cloud',
    description: 'GPT-4o, GPT-4.1, and o-series models via OpenAI API.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    shortName: 'Anthropic',
    category: 'cloud',
    description: 'Claude Sonnet and Haiku models via Anthropic Messages API.',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: [
      'claude-sonnet-4-20250514',
      'claude-3-7-sonnet-latest',
      'claude-3-5-haiku-latest',
    ],
    keyPlaceholder: 'sk-ant-...',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    category: 'cloud',
    description: 'Gemini 2.5 Flash and Pro via Gemini OpenAI-compatible API.',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    keyPlaceholder: 'AIza...',
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    category: 'cloud',
    description: 'Low-latency Llama and Qwen inference on Groq LPUs.',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'],
    keyPlaceholder: 'gsk_...',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    category: 'cloud',
    description: 'Unified gateway to 100+ open and frontier models.',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: [
      'openai/gpt-4o-mini',
      'anthropic/claude-sonnet-4',
      'google/gemini-2.5-flash',
      'deepseek/deepseek-chat-v3-0324',
    ],
    keyPlaceholder: 'sk-or-...',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    category: 'cloud',
    description: 'DeepSeek Chat and DeepSeek Reasoner models.',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'ollama',
    name: 'Ollama / LM Studio (LAN)',
    shortName: 'Ollama LAN',
    category: 'lan',
    description: 'Connect to Ollama or LM Studio running on your computer over Wi-Fi.',
    defaultBaseUrl: 'http://192.168.1.10:11434/v1',
    requiresApiKey: false,
    allowsCustomBaseUrl: true,
    suggestedModels: ['llama3.2:latest', 'qwen2.5:7b', 'mistral:latest'],
    keyPlaceholder: 'Optional API key',
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
    shortName: 'Custom API',
    category: 'lan',
    description: 'Any vLLM, LiteLLM, LocalAI, or OpenAI-compatible endpoint.',
    defaultBaseUrl: 'https://api.example.com/v1',
    requiresApiKey: false,
    allowsCustomBaseUrl: true,
    suggestedModels: [],
    keyPlaceholder: 'Optional Bearer token',
  },
];

export function getProviderPreset(id: ProviderId): ProviderPreset {
  return PROVIDER_PRESETS.find((p) => p.id === id) ?? PROVIDER_PRESETS[0];
}

export interface RemoteProviderConfig {
  providerId?: RemoteProviderId;
  label: string;
  baseUrl: string;
  modelName: string;
  apiKey?: string;
}

export const DEFAULT_REMOTE_CONFIG: RemoteProviderConfig = {
  providerId: 'ollama',
  label: 'Ollama / LM Studio (LAN)',
  baseUrl: 'http://192.168.1.10:11434/v1',
  modelName: '',
  apiKey: '',
};

export function normalizeOpenAiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid URL (e.g. http://192.168.1.10:11434/v1).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// or https:// endpoints are supported.');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '') {
    return `${parsed.origin}/v1`;
  }
  return `${parsed.origin}${cleanPath}`;
}

export function parseSseContentLines(chunkText: string): {
  tokens: string[];
  done: boolean;
} {
  const tokens: string[] = [];
  let done = false;

  const lines = chunkText.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) continue;
    const payload = line.slice('data:'.length).trim();
    if (payload === '[DONE]') {
      done = true;
      continue;
    }
    try {
      const json = JSON.parse(payload) as {
        choices?: { delta?: { content?: string }; message?: { content?: string } }[];
        type?: string;
        delta?: { type?: string; text?: string };
      };
      if (json.type === 'message_stop') {
        done = true;
        continue;
      }
      const delta =
        json.choices?.[0]?.delta?.content ??
        json.choices?.[0]?.message?.content ??
        (json.type === 'content_block_delta' ? json.delta?.text : undefined);
      if (typeof delta === 'string' && delta.length > 0) {
        tokens.push(delta);
      }
    } catch {
      // Ignore partial JSON lines across chunk boundaries
    }
  }

  return { tokens, done };
}

function buildProviderHeaders(
  providerId: RemoteProviderId | undefined,
  apiKey?: string,
  withContentType = false
): Record<string, string> {
  const headers: Record<string, string> = withContentType
    ? { 'Content-Type': 'application/json' }
    : { Accept: 'application/json' };

  const trimmedKey = apiKey?.trim();
  if (!trimmedKey) return headers;

  if (providerId === 'anthropic') {
    headers['x-api-key'] = trimmedKey;
    headers['anthropic-version'] = '2023-06-01';
  } else {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }
  return headers;
}

function toAnthropicMessageContent(content: string | RemoteContentPart[]) {
  if (typeof content === 'string') return content;
  return content.map((part) => {
    if (part.type === 'text') {
      return { type: 'text', text: part.text };
    }
    const match = part.image_url.url.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return { type: 'text', text: '[Image attachment]' };
    }
    return {
      type: 'image',
      source: {
        type: 'base64',
        media_type: match[1],
        data: match[2],
      },
    };
  });
}

class RemoteOpenAiProvider {
  private controller: AbortController | null = null;

  async fetchModels(
    rawBaseUrl: string,
    apiKey?: string,
    providerId?: RemoteProviderId
  ): Promise<string[]> {
    const preset = providerId ? getProviderPreset(providerId) : null;
    const baseUrl = normalizeOpenAiBaseUrl(rawBaseUrl);
    if (preset?.requiresApiKey && !apiKey?.trim()) {
      throw new Error(`Enter your ${preset.shortName} API key first.`);
    }

    const headers = buildProviderHeaders(providerId, apiKey, false);
    const res = await fetch(`${baseUrl}/models`, { headers });
    if (!res.ok) {
      if (providerId === 'anthropic' && preset?.suggestedModels.length) {
        return preset.suggestedModels;
      }
      throw new Error(`Endpoint returned HTTP ${res.status} when listing models.`);
    }

    const data = (await res.json()) as { data?: { id?: string }[] };
    const ids = (data.data ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    if (ids.length === 0) {
      if (preset?.suggestedModels.length) return preset.suggestedModels;
      throw new Error('Connected, but no models were returned by /models.');
    }
    return ids;
  }

  async streamReply(
    config: RemoteProviderConfig,
    messages: RemoteChatMessage[],
    onToken: (accumulatedText: string) => void,
    temperature = 0.7
  ): Promise<GenerationResult> {
    const baseUrl = normalizeOpenAiBaseUrl(config.baseUrl);
    const providerId = config.providerId ?? 'ollama';
    const preset = getProviderPreset(providerId);

    if (preset.requiresApiKey && !config.apiKey?.trim()) {
      throw new Error(`Enter your ${preset.shortName} API key in Providers first.`);
    }
    if (!config.modelName.trim()) {
      throw new Error('Select or enter a model name first.');
    }

    this.abort();
    const controller = new AbortController();
    this.controller = controller;

    const headers = buildProviderHeaders(providerId, config.apiKey, true);
    const startedAt = Date.now();
    const isAnthropic = providerId === 'anthropic';

    const endpointUrl = isAnthropic ? `${baseUrl}/messages` : `${baseUrl}/chat/completions`;
    const bodyPayload = isAnthropic
      ? {
          model: config.modelName.trim(),
          max_tokens: 2048,
          temperature: Math.min(1, Math.max(0, temperature)),
          system: messages
            .filter((m) => m.role === 'system')
            .map((m) => (typeof m.content === 'string' ? m.content : ''))
            .filter(Boolean)
            .join('\n\n'),
          messages: messages
            .filter((m) => m.role !== 'system')
            .map((m) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: toAnthropicMessageContent(m.content),
            })),
          stream: true,
        }
      : {
          model: config.modelName.trim(),
          messages,
          temperature,
          stream: true,
        };

    try {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(
          `${preset.shortName} HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`
        );
      }

      let accumulated = '';
      let approxTokens = 0;

      const reader = res.body?.getReader?.();
      if (reader) {
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lastNewline = buffer.lastIndexOf('\n');
          if (lastNewline === -1) continue;

          const completeSlice = buffer.slice(0, lastNewline + 1);
          buffer = buffer.slice(lastNewline + 1);

          const parsed = parseSseContentLines(completeSlice);
          for (const tok of parsed.tokens) {
            accumulated += tok;
            approxTokens += 1;
          }
          if (parsed.tokens.length > 0) {
            onToken(accumulated);
          }
          if (parsed.done) break;
        }
        if (buffer.trim().length > 0) {
          const tail = parseSseContentLines(buffer);
          for (const tok of tail.tokens) {
            accumulated += tok;
            approxTokens += 1;
          }
          if (tail.tokens.length > 0) onToken(accumulated);
        }
      } else {
        const text = await res.text();
        if (text.includes('data:')) {
          const parsed = parseSseContentLines(text);
          accumulated = parsed.tokens.join('');
          approxTokens = parsed.tokens.length;
        } else {
          const json = JSON.parse(text) as {
            choices?: { message?: { content?: string } }[];
            content?: { type?: string; text?: string }[];
            usage?: { completion_tokens?: number; output_tokens?: number };
          };
          accumulated =
            json.choices?.[0]?.message?.content ??
            json.content?.find((b) => b.type === 'text')?.text ??
            '';
          approxTokens =
            json.usage?.completion_tokens ??
            json.usage?.output_tokens ??
            Math.max(1, Math.round(accumulated.length / 4));
        }
        onToken(accumulated);
      }

      const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
      const tps = approxTokens > 0 ? Number((approxTokens / elapsedSec).toFixed(1)) : 0;

      return {
        text: accumulated.trim(),
        tokensPredicted: approxTokens,
        tokensPerSecond: tps,
      };
    } finally {
      if (this.controller === controller) {
        this.controller = null;
      }
    }
  }

  abort(): void {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
  }
}

export const remoteProvider = new RemoteOpenAiProvider();
