import React from 'react';
import { Cloud, Cpu, Globe, Server, Smartphone } from 'lucide-react';
import type { ProviderId } from '@/services/remoteProvider';

interface ProviderBadgeProps {
  providerId: ProviderId;
  className?: string;
}

const MONOGRAMS: Record<ProviderId, string> = {
  local: 'GGUF',
  openai: 'OAI',
  anthropic: 'ANT',
  gemini: 'GEM',
  groq: 'GRQ',
  openrouter: 'OR',
  deepseek: 'DS',
  ollama: 'LAN',
  custom: 'API',
};

export function ProviderBadge({ providerId, className = '' }: ProviderBadgeProps) {
  const iconClass = 'h-4 w-4 text-[#A1A1AA]';
  const icon =
    providerId === 'local' ? (
      <Smartphone className={iconClass} strokeWidth={1.65} />
    ) : providerId === 'ollama' ? (
      <Server className={iconClass} strokeWidth={1.65} />
    ) : providerId === 'custom' ? (
      <Globe className={iconClass} strokeWidth={1.65} />
    ) : providerId === 'groq' ? (
      <Cpu className={iconClass} strokeWidth={1.65} />
    ) : (
      <Cloud className={iconClass} strokeWidth={1.65} />
    );

  return (
    <div
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#16161B] ${className}`}
      aria-hidden="true"
      title={MONOGRAMS[providerId]}>
      {icon}
    </div>
  );
}
