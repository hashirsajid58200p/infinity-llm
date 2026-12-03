import React from 'react';
import { IconifyIcon, type IconifyName } from '@/dom/components/icons/IconifyIcons';
import type { ProviderId } from '@/services/remoteProvider';

interface ProviderBadgeProps {
  providerId: ProviderId;
  className?: string;
  iconClassName?: string;
}

const LABELS: Record<ProviderId, string> = {
  local: 'On-Device',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  deepseek: 'DeepSeek',
  mistral: 'Mistral',
  xai: 'xAI',
  together: 'Together',
  fireworks: 'Fireworks',
  perplexity: 'Perplexity',
  ollama: 'Ollama LAN',
  custom: 'Custom API',
};

const ICON_BY_PROVIDER: Record<ProviderId, IconifyName> = {
  local: 'local',
  openai: 'openai',
  anthropic: 'anthropic',
  gemini: 'gemini',
  groq: 'groq',
  openrouter: 'openrouter',
  deepseek: 'deepseek',
  mistral: 'mistral',
  xai: 'xai',
  together: 'together',
  fireworks: 'fireworks',
  perplexity: 'perplexity',
  ollama: 'ollama',
  custom: 'custom',
};

export function ProviderBadge({
  providerId,
  className = '',
  iconClassName = 'h-4 w-4 text-[#E4E4E7]',
}: ProviderBadgeProps) {
  return (
    <div
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#16161B] ${className}`}
      aria-hidden="true"
      title={LABELS[providerId]}>
      <IconifyIcon name={ICON_BY_PROVIDER[providerId]} className={iconClassName} />
    </div>
  );
}
