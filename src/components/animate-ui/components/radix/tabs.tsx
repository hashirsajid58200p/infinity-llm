'use client';

import * as React from 'react';

import {
  Tabs as TabsPrimitive,
  TabsContent as TabsContentPrimitive,
  TabsContents as TabsContentsPrimitive,
  TabsHighlight as TabsHighlightPrimitive,
  TabsHighlightItem as TabsHighlightItemPrimitive,
  TabsList as TabsListPrimitive,
  TabsTrigger as TabsTriggerPrimitive,
  type TabsContentProps as TabsContentPrimitiveProps,
  type TabsContentsProps as TabsContentsPrimitiveProps,
  type TabsListProps as TabsListPrimitiveProps,
  type TabsProps as TabsPrimitiveProps,
  type TabsTriggerProps as TabsTriggerPrimitiveProps,
} from '@/components/animate-ui/primitives/radix/tabs';
import { cn } from '@/lib/utils';

export function Tabs({ className, ...props }: TabsPrimitiveProps) {
  return <TabsPrimitive className={cn('flex flex-col', className)} {...props} />;
}

export function TabsList({
  className,
  highlightClassName,
  ...props
}: TabsListPrimitiveProps & { highlightClassName?: string }) {
  return (
    <TabsHighlightPrimitive
      className={cn(
        'rounded-lg border border-white/[0.12] bg-[#18181D] shadow-sm',
        highlightClassName
      )}>
      <TabsListPrimitive
        className={cn(
          'inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0D0D10] p-1 text-[#A1A1AA]',
          className
        )}
        {...props}
      />
    </TabsHighlightPrimitive>
  );
}

export function TabsTrigger({
  value,
  className,
  children,
  ...props
}: TabsTriggerPrimitiveProps & { value: string }) {
  return (
    <TabsHighlightItemPrimitive value={value} className="flex-1">
      <TabsTriggerPrimitive
        value={value}
        className={cn(
          'relative z-10 inline-flex min-h-8 w-full items-center justify-center rounded-lg px-3 text-xs font-medium transition-colors data-[state=active]:text-[#F4F4F5] data-[state=inactive]:text-[#71717A] data-[state=inactive]:hover:text-[#A1A1AA]',
          className
        )}
        {...props}>
        {children}
      </TabsTriggerPrimitive>
    </TabsHighlightItemPrimitive>
  );
}

export function TabsContents(props: TabsContentsPrimitiveProps) {
  return <TabsContentsPrimitive {...props} />;
}

export function TabsContent({ className, ...props }: TabsContentPrimitiveProps) {
  return <TabsContentPrimitive className={cn('outline-none', className)} {...props} />;
}
