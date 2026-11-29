import React from 'react';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const brandMarkAsset: unknown = require('@/assets/images/brand-mark.png');

interface BrandMarkProps {
  size?: 'sm' | 'md';
  className?: string;
}

function resolveAssetSrc(asset: unknown): string {
  if (typeof asset === 'string') return asset;
  if (
    asset &&
    typeof asset === 'object' &&
    'uri' in asset &&
    typeof (asset as { uri?: unknown }).uri === 'string'
  ) {
    return (asset as { uri: string }).uri;
  }
  return '';
}

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const src = resolveAssetSrc(brandMarkAsset);
  const boxClass = size === 'sm' ? 'h-6 w-6 rounded-md p-1' : 'h-8 w-8 rounded-lg p-1';

  return (
    <div
      className={`flex shrink-0 items-center justify-center border border-white/15 bg-[#111115] ${boxClass} ${className}`}
      aria-hidden="true">
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain"
          draggable={false}
        />
      ) : (
        <svg viewBox="0 0 24 24" className="h-full w-full text-[#E4E4E7]" fill="none">
          <path
            d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
