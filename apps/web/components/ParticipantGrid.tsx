'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { PlayerPublic } from '@sipaling/shared';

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
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-arcade-purple" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama teman..."
          className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-white/40 focus:border-arcade-blue focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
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
              onClick={() => onSelect(player)}
              className={`pixel-btn flex min-h-[56px] flex-col items-center justify-center rounded-xl border-2 px-3 py-2 text-center transition ${
                isSelected
                  ? 'border-arcade-yellow bg-arcade-yellow/20 text-arcade-yellow shadow-neon-yellow'
                  : isOccupiedInJoin
                  ? 'cursor-not-allowed border-white/10 bg-arcade-bg/50 text-white/35'
                  : 'border-arcade-purple/40 bg-arcade-bg/80 text-white hover:border-arcade-blue hover:bg-arcade-surface'
              }`}
            >
              <span className="text-base font-bold leading-tight">{player.name}</span>
              {isOccupiedInJoin && (
                <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-rose-300/80">
                  Sudah Join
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
