'use client';

import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { PlayerPublic } from '@sipaling/shared';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { playTap, triggerHaptic } from '@/lib/sfx';

interface ParticipantGridProps {
  players: PlayerPublic[];
  selectedId: string | null;
  onSelect: (player: PlayerPublic) => void;
  mode: 'join' | 'vote';
  myPlayerId?: string;
  disabled?: boolean;
}

export function ParticipantGrid({
  players,
  selectedId,
  onSelect,
  mode,
  myPlayerId,
  disabled = false,
}: ParticipantGridProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const sorted = players
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, search]);

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-arcade-purple" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama teman..."
          className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg py-2.5 pl-10 pr-10 text-base text-white placeholder:text-white/40 focus:border-arcade-blue focus:outline-none"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
        {filtered.map((player) => {
          const isSelected = selectedId === player.id;
          const isOccupiedInJoin = mode === 'join' && player.isClaimed;
          const isSelfInVote = mode === 'vote' && myPlayerId === player.id;
          const isButtonDisabled = disabled || isOccupiedInJoin;

          return (
            <button
              key={player.id}
              type="button"
              disabled={isButtonDisabled}
              onClick={() => {
                playTap();
                triggerHaptic(12);
                onSelect(player);
              }}
              className={`pixel-btn relative flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition ${
                isSelected
                  ? 'border-arcade-yellow bg-arcade-yellow/25 text-arcade-yellow shadow-neon-yellow'
                  : isOccupiedInJoin
                  ? 'cursor-not-allowed border-white/10 bg-arcade-bg/50 text-white/35'
                  : 'border-arcade-purple/40 bg-arcade-bg/85 text-white hover:border-arcade-blue hover:bg-arcade-surface'
              }`}
            >
              {isSelected && (
                <span className="absolute right-1 top-1 rounded-full bg-arcade-yellow p-0.5 text-arcade-bg">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              )}
              <PlayerAvatar
                name={player.name}
                avatarUrl={player.avatarUrl}
                size="xs"
                className="mb-1"
                decorative
              />
              <span className="w-full truncate text-sm font-bold leading-tight sm:text-base">
                {player.name}
              </span>
              {isOccupiedInJoin && (
                <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-rose-300/80">
                  Terisi
                </span>
              )}
              {isSelfInVote && (
                <span className="mt-0.5 text-[10px] font-medium text-arcade-blue">
                  (Kamu)
                </span>
              )}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="py-4 text-center text-sm text-white/60">
          Nama tidak ditemukan.
        </p>
      )}
    </div>
  );
}
