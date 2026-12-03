import type { ReactNode } from 'react';
import { IconifyIcon } from '@/dom/components/icons/IconifyIcons';

interface SubPageHeaderProps {
  title: string;
  onBack: () => void;
  rightSlot?: ReactNode;
}

export function SubPageHeader({ title, onBack, rightSlot }: SubPageHeaderProps) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 bg-[#050507]/90 px-4 pt-[max(12px,var(--safe-top))] pb-3 backdrop-blur-xl">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#E4E4E7] transition-colors hover:bg-white/[0.06] active:scale-95">
        <IconifyIcon name="arrowLeft" className="h-5 w-5" />
      </button>
      <h1 className="truncate text-[16px] font-semibold tracking-tight text-[#F4F4F5]">
        {title}
      </h1>
      <div className="flex min-w-10 items-center justify-end">{rightSlot}</div>
    </header>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <p className="mb-2 px-1.5 text-[12px] font-medium tracking-wide text-[#71717A]">
      {children}
    </p>
  );
}

export function SettingsGroup({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#0D0D10] divide-y divide-white/[0.06] ${className}`}>
      {children}
    </div>
  );
}

interface SettingsRowProps {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  value?: ReactNode;
  rightSlot?: ReactNode;
  destructive?: boolean;
  onClick?: () => void;
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  rightSlot,
  destructive = false,
  onClick,
}: SettingsRowProps) {
  const interactive = Boolean(onClick);
  const Content = (
    <>
      {icon ? (
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            destructive
              ? 'bg-red-500/10 text-red-400'
              : 'bg-white/[0.05] text-[#D4D4D8]'
          }`}>
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 text-left">
        <p
          className={`truncate text-[14.5px] font-medium ${
            destructive ? 'text-red-400' : 'text-[#F4F4F5]'
          }`}>
          {title}
        </p>
        {subtitle ? (
          <p className="mt-0.5 truncate text-[12px] text-[#71717A]">{subtitle}</p>
        ) : null}
      </div>
      {value ? (
        <span className="shrink-0 text-[12.5px] text-[#A1A1AA]">{value}</span>
      ) : null}
      {rightSlot ?? (
        interactive ? (
          <IconifyIcon name="chevronRight" className="h-4 w-4 shrink-0 text-[#52525B]" />
        ) : null
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-white/[0.03] active:bg-white/[0.05]">
        {Content}
      </button>
    );
  }

  return <div className="flex w-full items-center gap-3.5 px-4 py-3.5">{Content}</div>;
}
