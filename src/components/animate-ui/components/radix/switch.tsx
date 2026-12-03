'use client';

import * as React from 'react';

import {
  Switch as SwitchPrimitive,
  SwitchThumb as SwitchThumbPrimitive,
  type SwitchProps as SwitchPrimitiveProps,
} from '@/components/animate-ui/primitives/radix/switch';
import { cn } from '@/lib/utils';

export function ObsidianSwitch({ className, ...props }: SwitchPrimitiveProps) {
  return (
    <SwitchPrimitive
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:border-white/30 data-[state=checked]:bg-[#F4F4F5] data-[state=unchecked]:border-white/10 data-[state=unchecked]:bg-[#16161B]',
        className
      )}
      {...props}>
      <SwitchThumbPrimitive
        pressedAnimation={{ width: 20 }}
        className="pointer-events-none block h-4.5 w-4.5 rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[#050507] data-[state=unchecked]:translate-x-0 data-[state=unchecked]:bg-[#A1A1AA]"
      />
    </SwitchPrimitive>
  );
}
