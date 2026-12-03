import type { GenerationResult } from '@/services/llmService';

export type RemoteContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface RemoteChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | RemoteContentPart[];
}

export type ExecutionMode = 'local' | 'remote';
export type ReasoningEffort = 'off' | 'low' | 'medium' | 'high';

export type RemoteProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'deepseek'
  | 'mistral'
  | 'xai'
  | 'together'
  | 'fireworks'
  | 'perplexity'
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
    description: 'Run open-weight GGUF & Vision mmproj models directly on your phone offline.',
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
    description: 'GPT-4o, GPT-4.1, and o-series reasoning models via OpenAI API.',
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
    description: 'Ultra-low-latency Llama and Qwen inference on Groq LPUs.',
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
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    category: 'cloud',
    description: 'Mistral Large, Small, Codestral, and Pixtral models.',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['mistral-small-latest', 'mistral-large-latest', 'codestral-latest'],
    keyPlaceholder: 'Mistral API key',
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    shortName: 'xAI',
    category: 'cloud',
    description: 'Grok 3 and Grok Vision via xAI OpenAI-compatible API.',
    defaultBaseUrl: 'https://api.x.ai/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['grok-3-mini-beta', 'grok-3-beta', 'grok-2-vision-1212'],
    keyPlaceholder: 'xai-...',
  },
  {
    id: 'together',
    name: 'Together AI',
    shortName: 'Together',
    category: 'cloud',
    description: 'Serverless Llama, Qwen, and DeepSeek endpoints on Together.',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: [
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      'Qwen/Qwen2.5-72B-Instruct-Turbo',
      'deepseek-ai/DeepSeek-R1',
    ],
    keyPlaceholder: 'Together API key',
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    shortName: 'Fireworks',
    category: 'cloud',
    description: 'High-throughput open-weight inference API.',
    defaultBaseUrl: 'https://api.fireworks.ai/inference/v1',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: [
      'accounts/fireworks/models/llama-v3p3-70b-instruct',
      'accounts/fireworks/models/deepseek-v3',
    ],
    keyPlaceholder: 'fw_...',
  },
  {
    id: 'perplexity',
    name: 'Perplexity Sonar',
    shortName: 'Perplexity',
    category: 'cloud',
    description: 'Live web-grounded answers with Sonar models.',
    defaultBaseUrl: 'https://api.perplexity.ai',
    requiresApiKey: true,
    allowsCustomBaseUrl: false,
    suggestedModels: ['sonar', 'sonar-pro', 'sonar-reasoning-pro'],
    keyPlaceholder: 'pplx-...',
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
  reasoningEffort?: ReasoningEffort;
}

export const DEFAULT_REMOTE_CONFIG: RemoteProviderConfig = {
  providerId: 'ollama',
  label: 'Ollama / LM Studio (LAN)',
  baseUrl: 'http://192.168.1.10:11434/v1',
  modelName: '',
  apiKey: '',
  reasoningEffort: 'medium',
};

export function isPrivateLanHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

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
  if (parsed.protocol === 'http:' && !isPrivateLanHost(parsed.hostname)) {
    throw new Error('Use https:// for remote cloud endpoints (http:// is reserved for local LAN hosts).');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!cleanPath || cleanPath === '') {
    // Perplexity serves directly from https://api.perplexity.ai/chat/completions
    if (parsed.hostname.endsWith('perplexity.ai')) {
      return parsed.origin;
    }
    return `${parsed.origin}/v1`;
  }
  return `${parsed.origin}${cleanPath}`;
}

export function parseSseContentExtended(chunkText: string): {
  tokens: string[];
  reasoningTokens: string[];
  done: boolean;
  isTruncated: boolean;
} {
  const tokens: string[] = [];
  const reasoningTokens: string[] = [];
  let done = false;
  let isTruncated = false;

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
        choices?: {
          finish_reason?: string | null;
          delta?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
          };
          message?: {
            content?: string | null;
            reasoning_content?: string | null;
          };
        }[];
        type?: string;
        delta?: {
          type?: string;
          text?: string;
          thinking?: string;
          stop_reason?: string | null;
        };
      };
      if (json.type === 'message_stop') {
        done = true;
        continue;
      }
      if (json.type === 'message_delta' && json.delta?.stop_reason === 'max_tokens') {
        isTruncated = true;
      }

      const choice = json.choices?.[0];
      if (choice?.finish_reason === 'length') {
        isTruncated = true;
      }

      const reasoningDelta =
        choice?.delta?.reasoning_content ??
        choice?.delta?.reasoning ??
        choice?.message?.reasoning_content ??
        (json.type === 'content_block_delta' && json.delta?.type === 'thinking_delta'
          ? json.delta?.thinking
          : undefined);

      if (typeof reasoningDelta === 'string' && reasoningDelta.length > 0) {
        reasoningTokens.push(reasoningDelta);
      }

      const contentDelta =
        choice?.delta?.content ??
        choice?.message?.content ??
        (json.type === 'content_block_delta' && json.delta?.type !== 'thinking_delta'
          ? json.delta?.text
          : undefined);
      if (typeof contentDelta === 'string' && contentDelta.length > 0) {
        tokens.push(contentDelta);
      }
    } catch {
      // Ignore partial JSON lines across chunk boundaries
    }
  }

  return { tokens, reasoningTokens, done, isTruncated };
}

export function parseSseContentLines(chunkText: string): {
  tokens: string[];
  done: boolean;
} {
  const { tokens, done } = parseSseContentExtended(chunkText);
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

function supportsReasoningEffortParam(providerId: RemoteProviderId, modelName: string): boolean {
  const lower = modelName.toLowerCase();
  if (providerId === 'openai') {
    return /^o[134]|gpt-5|reasoning/.test(lower);
  }
  if (providerId === 'xai') {
    return lower.includes('grok-3-mini');
  }
  return false;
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
    if (providerId === 'perplexity' && preset?.suggestedModels.length) {
      return preset.suggestedModels;
    }

    const headers = buildProviderHeaders(providerId, apiKey, false);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/models`, { headers, signal: controller.signal });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Timed out reaching ${baseUrl}. Check Wi-Fi, server host, or port.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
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
    onToken: (accumulatedText: string, accumulatedThinking?: string) => void,
    temperature = 0.7,
    options?: { reasoningEffort?: ReasoningEffort }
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
    const effort = options?.reasoningEffort ?? config.reasoningEffort ?? 'medium';

    const endpointUrl = isAnthropic ? `${baseUrl}/messages` : `${baseUrl}/chat/completions`;
    const openAiExtras: Record<string, unknown> = {};
    if (
      effort !== 'off' &&
      supportsReasoningEffortParam(providerId, config.modelName.trim())
    ) {
      openAiExtras.reasoning_effort = effort;
    }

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
          ...openAiExtras,
        };

    let timedOut = false;
    const connectTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 25_000);

    try {
      let res: Response;
      try {
        res = await fetch(endpointUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(bodyPayload),
          signal: controller.signal,
        });
      } catch (err) {
        if (timedOut && err instanceof Error && err.name === 'AbortError') {
          throw new Error(
            `${preset.shortName} connection timed out. Check your internet or LAN server.`
          );
        }
        throw err;
      } finally {
        clearTimeout(connectTimer);
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(
          `${preset.shortName} HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`
        );
      }

      let accumulated = '';
      let accumulatedThinking = '';
      let approxTokens = 0;
      let isTruncated = false;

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

          const parsed = parseSseContentExtended(completeSlice);
          if (parsed.isTruncated) isTruncated = true;
          for (const rt of parsed.reasoningTokens) {
            accumulatedThinking += rt;
            approxTokens += 1;
          }
          for (const tok of parsed.tokens) {
            accumulated += tok;
            approxTokens += 1;
          }
          if (parsed.tokens.length > 0 || parsed.reasoningTokens.length > 0) {
            onToken(accumulated, accumulatedThinking || undefined);
          }
          if (parsed.done) break;
        }
        if (buffer.trim().length > 0) {
          const tail = parseSseContentExtended(buffer);
          if (tail.isTruncated) isTruncated = true;
          for (const rt of tail.reasoningTokens) {
            accumulatedThinking += rt;
            approxTokens += 1;
          }
          for (const tok of tail.tokens) {
            accumulated += tok;
            approxTokens += 1;
          }
          if (tail.tokens.length > 0 || tail.reasoningTokens.length > 0) {
            onToken(accumulated, accumulatedThinking || undefined);
          }
        }
      } else {
        const text = await res.text();
        if (text.includes('data:')) {
          const parsed = parseSseContentExtended(text);
          accumulated = parsed.tokens.join('');
          accumulatedThinking = parsed.reasoningTokens.join('');
          approxTokens = parsed.tokens.length + parsed.reasoningTokens.length;
          isTruncated = parsed.isTruncated;
        } else {
          const json = JSON.parse(text) as {
            choices?: {
              finish_reason?: string | null;
              message?: { content?: string; reasoning_content?: string };
            }[];
            content?: { type?: string; text?: string; thinking?: string }[];
            stop_reason?: string | null;
            usage?: { completion_tokens?: number; output_tokens?: number };
          };
          accumulated =
            json.choices?.[0]?.message?.content ??
            json.content?.find((b) => b.type === 'text')?.text ??
            '';
          accumulatedThinking =
            json.choices?.[0]?.message?.reasoning_content ??
            json.content?.find((b) => b.type === 'thinking')?.thinking ??
            '';
          isTruncated =
            json.choices?.[0]?.finish_reason === 'length' || json.stop_reason === 'max_tokens';
          approxTokens =
            json.usage?.completion_tokens ??
            json.usage?.output_tokens ??
            Math.max(1, Math.round(accumulated.length / 4));
        }
        onToken(accumulated, accumulatedThinking || undefined);
      }

      const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
      const tps = approxTokens > 0 ? Number((approxTokens / elapsedSec).toFixed(1)) : 0;

      return {
        text: accumulated.trim(),
        thinking: accumulatedThinking.trim() || undefined,
        tokensPredicted: approxTokens,
        tokensPerSecond: tps,
        isTruncated,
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
