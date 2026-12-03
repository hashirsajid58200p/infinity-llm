import React from 'react';
import { motion } from 'motion/react';

import type { ShellScreen } from '@/dom/bridge/types';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';
import LiquidChrome from '@/dom/components/LiquidChrome';
import ShinyText from '@/dom/components/ShinyText';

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

  const splitPoint = Math.min(displayText.length, 72);
  const leadPhrase = displayText.slice(0, splitPoint);
  const tailPhrase = displayText.slice(splitPoint);

  return (
    <div className="flex h-dvh w-full flex-col items-center justify-between overflow-hidden bg-[#050507] px-6 pb-[var(--safe-bottom)] pt-[var(--safe-top)]">
      {/* Top Minimal Close Control */}
      <div className="pt-2">
        <motion.button
          type="button"
          whileTap={reducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => {
            onHaptic('tick');
            onNavigate('chat');
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#0D0D10] px-4 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/25 hover:text-[#F4F4F5]">
          <IconifyIcon name="close" className="h-3.5 w-3.5" />
          Close focus
        </motion.button>
      </div>

      {/* Molten-Silver Orb Centerpiece */}
      <div className="flex flex-col items-center gap-5">
        <div className="relative flex h-44 w-44 items-center justify-center rounded-full border border-white/[0.08] p-1.5 sm:h-48 sm:w-48">
          <div className="h-full w-full overflow-hidden rounded-full border border-white/[0.14] bg-[#0D0D10]">
            {reducedMotion ? (
              <div className="h-full w-full rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#A1A1AA_45%,#18181B_100%)]" />
            ) : (
              <LiquidChrome
                color="#E4E4E7"
                speed={isGenerating ? 0.85 : 0.22}
                amplitude={isGenerating ? 0.44 : 0.2}
                interactive={!isGenerating}
                lightMode={false}
                maxDevicePixelRatio={1}
                className="h-full w-full"
              />
            )}
          </div>
        </div>

        <div className="text-center text-xs font-medium tracking-wide text-[#71717A]">
          {isGenerating ? (
            <ShinyText
              text="Synthesizing response"
              color="#71717A"
              shineColor="#F4F4F5"
              speed={1.8}
              disabled={reducedMotion}
            />
          ) : (
            activeModelName || 'No active provider'
          )}
        </div>

        <p className="max-w-[330px] text-center text-[17px] font-medium leading-[1.4] tracking-[-0.01em]">
          <span className="text-[#F4F4F5]">{leadPhrase}</span>
          {tailPhrase && <span className="text-[#52525B]">{tailPhrase}</span>}
        </p>
      </div>

      {/* Tactile Bottom Controls */}
      <div className="flex items-center gap-6 pb-2">
        <motion.button
          type="button"
          aria-label="Stop generation"
          disabled={!isGenerating}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          onClick={() => {
            onHaptic('pulse');
            onStop();
          }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0D10] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] disabled:opacity-30">
          <IconifyIcon name="stop" className="h-4 w-4" />
        </motion.button>

        <motion.button
          type="button"
          aria-label="Return to chat thread"
          whileTap={reducedMotion ? undefined : { scale: 0.94 }}
          onClick={() => {
            onHaptic('stamp');
            onNavigate('chat');
          }}
          className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#F4F4F5] text-[#050507] transition-colors hover:bg-white">
          <IconifyIcon name="wave" className="h-5 w-5" />
        </motion.button>

        <motion.button
          type="button"
          aria-label="Open prompt composer"
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          onClick={() => {
            onHaptic('tick');
            onNavigate('home');
          }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.09] bg-[#0D0D10] text-[#A1A1AA] transition-colors hover:text-[#F4F4F5]">
          <IconifyIcon name="compose" className="h-4 w-4" />
        </motion.button>
      </div>
    </div>
  );
}
