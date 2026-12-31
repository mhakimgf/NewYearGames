'use client';

import { useEffect, useState } from 'react';
import { resolveAvatarUrl } from '@/lib/api';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';

interface PlayerAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  className?: string;
  decorative?: boolean;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
  '2xl': 'h-24 w-24 text-3xl sm:h-32 sm:w-32 sm:text-4xl',
  '3xl': 'h-28 w-28 text-4xl sm:h-40 sm:w-40 sm:text-5xl',
  '4xl': 'h-36 w-36 text-5xl sm:h-52 sm:w-52 sm:text-6xl',
};

const PALETTES = [
  'bg-violet-600/80 text-white border-violet-300/70',
  'bg-sky-600/80 text-white border-sky-300/70',
  'bg-amber-500/85 text-slate-950 border-yellow-200/80',
  'bg-rose-600/80 text-white border-rose-300/70',
  'bg-emerald-600/80 text-white border-emerald-300/70',
  'bg-fuchsia-600/80 text-white border-fuchsia-300/70',
  'bg-orange-500/85 text-slate-950 border-orange-200/80',
  'bg-cyan-600/80 text-white border-cyan-300/70',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function getPaletteIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % PALETTES.length;
}

export function PlayerAvatar({
  name,
  avatarUrl,
  size = 'sm',
  className = '',
  decorative = false,
}: PlayerAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const resolvedUrl = resolveAvatarUrl(avatarUrl);
  const showImage = Boolean(resolvedUrl) && !imgError;
  const paletteClass = PALETTES[getPaletteIndex(name || 'P')];

  return (
    <span
      aria-hidden={decorative || undefined}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 font-extrabold select-none ${SIZE_CLASSES[size]} ${
        showImage ? 'border-white/50 bg-arcade-bg' : paletteClass
      } ${className}`}
      title={decorative ? undefined : name}
    >
      {showImage ? (
        <img
          src={resolvedUrl!}
          alt={decorative ? '' : `Foto profil ${name}`}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <span className="leading-none">{getInitials(name)}</span>
      )}
    </span>
  );
}
