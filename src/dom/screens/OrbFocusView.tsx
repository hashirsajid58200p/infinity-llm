import React from 'react';
import { MessageSquare, Pause, Send, X } from 'lucide-react';

import type { ShellScreen } from '@/dom/bridge/types';
import LiquidChrome from '@/dom/components/LiquidChrome';

interface OrbFocusViewProps {
  activeModelName: string | null;
  isGenerating: boolean;
  streamingText: string;
  lastAssistantText: string;
  lastUserText: string;
  reducedMotion: boolean;
  onStop: () => void;
  onNavigate: (screen: ShellScreen) => void;
  onHaptic: (type: 'tick' | 'pulse' | 'stamp' | 'selection') => void;
}

export function OrbFocusView({
  activeModelName,
  isGenerating,
  streamingText,
  lastAssistantText,
  lastUserText,
  reducedMotion,
  onStop,
  onNavigate,
  onHaptic,
}: OrbFocusViewProps) {
  const displayText =
    (isGenerating ? streamingText : lastAssistantText) ||
    lastUserText ||
    'Ready for your next prompt';

  const splitPoint = Math.min(displayText.length, 68);
  const leadPhrase = displayText.slice(0, splitPoint);
  const tailPhrase = displayText.slice(splitPoint);

  return (
    <div className="flex h-dvh w-full flex-col items-center justify-between overflow-hidden bg-[#050507] px-6 pb-[var(--safe-bottom)] pt-[var(--safe-top)]">
      {/* Top Close Pill */}
      <div className="pt-2">
        <button
          type="button"
          onClick={() => {
            onHaptic('tick');
            onNavigate('chat');
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/15 bg-[#0D0D10] px-4 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/25">
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          Close focus
        </button>
      </div>

      {/* Molten-Silver Orb Centerpiece */}
      <div className="flex flex-col items-center gap-5">
        <div className="relative flex h-44 w-44 items-center justify-center rounded-full border border-white/15 bg-[#0D0D10] sm:h-48 sm:w-48">
          <div className="h-40 w-40 overflow-hidden rounded-full sm:h-44 sm:w-44">
            {reducedMotion ? (
              <div className="h-full w-full rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#A1A1AA_45%,#18181B_100%)]" />
            ) : (
              <LiquidChrome
                color="#E4E4E7"
                speed={isGenerating ? 0.85 : 0.25}
                amplitude={isGenerating ? 0.45 : 0.22}
                interactive={!isGenerating}
                lightMode={false}
                maxDevicePixelRatio={1}
                className="h-full w-full"
              />
            )}
          </div>
        </div>

        <div className="text-center text-xs font-medium text-[#71717A]">
          {isGenerating
            ? 'Generating response...'
            : activeModelName || 'No active provider'}
        </div>

        <p className="max-w-[320px] text-center text-lg font-medium leading-[1.35] tracking-tight">
          <span className="text-[#F4F4F5]">{leadPhrase}</span>
          {tailPhrase && <span className="text-[#71717A]">{tailPhrase}</span>}
        </p>
      </div>

      {/* Bottom Controls */}
      <div className="flex items-center gap-6 pb-2">
        <button
          type="button"
          aria-label="Stop generation"
          disabled={!isGenerating}
          onClick={() => {
            onHaptic('pulse');
            onStop();
          }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#16161B] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] disabled:opacity-35">
          <Pause className="h-4 w-4" strokeWidth={1.65} />
        </button>

        <button
          type="button"
          aria-label="Return to chat thread"
          onClick={() => {
            onHaptic('stamp');
            onNavigate('chat');
          }}
          className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F4F4F5] text-[#050507] transition-colors hover:bg-white">
          <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          aria-label="Open prompt composer"
          onClick={() => {
            onHaptic('tick');
            onNavigate('home');
          }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#16161B] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]">
          <Send className="h-4 w-4" strokeWidth={1.65} />
        </button>
      </div>
    </div>
  );
}
