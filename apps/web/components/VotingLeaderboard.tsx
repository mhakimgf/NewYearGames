'use client';

import { Crown, Medal, Trophy } from 'lucide-react';
import type { RoundRankingEntry, RoundResultDTO } from '@sipaling/shared';
import { PlayerAvatar } from '@/components/PlayerAvatar';

interface VotingLeaderboardProps {
  result: RoundResultDTO;
  variant: 'display' | 'mobile';
}

interface RankedEntry extends RoundRankingEntry {
  rank: number;
  pct: number;
  barPct: number;
}

function computeRankedEntries(result: RoundResultDTO): RankedEntry[] {
  const total = Math.max(0, result.totalVotes);
  const topVotes = Math.max(1, result.winnerVoteCount);
  let prevRank = 1;

  return result.rankings.map((entry, idx) => {
    const rank =
      idx > 0 && result.rankings[idx - 1].votes === entry.votes ? prevRank : idx + 1;
    prevRank = rank;
    const pct = total > 0 ? Math.round((entry.votes / total) * 100) : 0;
    const barPct = Math.round((entry.votes / topVotes) * 100);
    return { ...entry, rank, pct, barPct };
  });
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) return 'border-arcade-yellow bg-arcade-yellow text-arcade-bg';
  if (rank === 2) return 'border-slate-300 bg-slate-200 text-slate-900';
  if (rank === 3) return 'border-amber-500 bg-amber-600/90 text-white';
  return 'border-arcade-purple/50 bg-arcade-surface text-arcade-blue';
}

export function VotingLeaderboard({ result, variant }: VotingLeaderboardProps) {
  const isDisplay = variant === 'display';
  const ranked = computeRankedEntries(result);

  if (ranked.length === 0) {
    return (
      <div className="mt-6 rounded-3xl border-2 border-arcade-purple/40 bg-arcade-bg/90 p-6 text-center">
        <Trophy className="mx-auto h-10 w-10 text-arcade-purple/70" />
        <p className="mt-3 text-base font-bold text-white/80">
          Belum ada vote masuk pada ronde ini.
        </p>
      </div>
    );
  }

  const tiedWinners = ranked.filter((r) => r.rank === 1);
  const first = ranked[0];
  const second = ranked[1] ?? null;
  const third = ranked[2] ?? null;
  const showPodium = !result.isTie && ranked.length >= 2;

  return (
    <div className={isDisplay ? 'mt-6 animate-arcade-pop space-y-6' : 'animate-arcade-pop space-y-4'}>
      {/* Winner Spotlight or Top-3 Arcade Podium */}
      <div className="space-y-3 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-arcade-yellow/60 bg-arcade-yellow/15 px-3 py-1 text-xs font-extrabold uppercase tracking-widest text-arcade-yellow">
          <Crown className="h-3.5 w-3.5" />
          {result.isTie ? 'SERI! PEMENANG BERSAMA' : 'PEMENANG RONDE INI'}
        </div>

        {result.isTie ? (
          <div className="animate-arcade-glow rounded-3xl border-2 border-arcade-yellow bg-arcade-bg/90 p-5 shadow-neon-yellow sm:p-6">
            <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8">
              {tiedWinners.map((winner) => (
                <div key={winner.playerId} className="flex flex-col items-center gap-2">
                  <div className="relative">
                    <Crown className="absolute -top-4 left-1/2 h-5 w-5 -translate-x-1/2 text-arcade-yellow drop-shadow" />
                    <PlayerAvatar
                      name={winner.name}
                      avatarUrl={winner.avatarUrl}
                      size={isDisplay ? 'xl' : 'lg'}
                      className="border-arcade-yellow shadow-neon-yellow"
                    />
                  </div>
                  <div className={isDisplay ? 'font-arcade text-xl text-arcade-yellow' : 'font-arcade text-sm text-arcade-yellow'}>
                    {winner.name}
                  </div>
                  <div className="text-xs font-bold text-white/85">
                    {winner.votes} suara ({winner.pct}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : showPodium ? (
          <div
            className={`mx-auto grid items-end gap-2 sm:gap-3 ${
              isDisplay ? 'max-w-3xl grid-cols-3 pt-4' : 'grid-cols-3 pt-3'
            }`}
          >
            {/* #2 Silver */}
            <div className="flex flex-col items-center">
              <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-slate-300/70 bg-slate-200/15 px-2 py-0.5 text-[10px] font-extrabold text-slate-200 sm:text-xs">
                <Medal className="h-3 w-3" />
                #{second!.rank}
              </div>
              <PlayerAvatar
                name={second!.name}
                avatarUrl={second!.avatarUrl}
                size={isDisplay ? 'lg' : 'md'}
                className="border-slate-300"
              />
              <div
                className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-2xl border-2 border-b-0 border-slate-300/60 bg-slate-300/15 px-1.5 ${
                  isDisplay ? 'min-h-[100px] py-3' : 'min-h-[76px] py-2'
                }`}
              >
                <div className={`w-full truncate font-extrabold text-white ${isDisplay ? 'text-base' : 'text-xs'}`}>
                  {second!.name}
                </div>
                <div className="text-[11px] font-bold text-slate-200">
                  {second!.votes} suara ({second!.pct}%)
                </div>
              </div>
            </div>

            {/* #1 Gold Champion */}
            <div className="flex flex-col items-center">
              <Crown className={`mb-1 text-arcade-yellow animate-bounce ${isDisplay ? 'h-7 w-7' : 'h-5 w-5'}`} />
              <PlayerAvatar
                name={first.name}
                avatarUrl={first.avatarUrl}
                size={isDisplay ? 'xl' : 'lg'}
                className="border-arcade-yellow shadow-neon-yellow"
              />
              <div
                className={`animate-arcade-glow mt-2 flex w-full flex-col items-center justify-center rounded-t-2xl border-2 border-b-0 border-arcade-yellow bg-arcade-yellow/20 px-1.5 shadow-neon-yellow ${
                  isDisplay ? 'min-h-[132px] py-4' : 'min-h-[96px] py-2.5'
                }`}
              >
                <div className={`w-full truncate font-arcade text-arcade-yellow ${isDisplay ? 'text-base sm:text-lg' : 'text-[11px]'}`}>
                  {first.name}
                </div>
                <div className={`mt-1 font-extrabold text-white ${isDisplay ? 'text-sm' : 'text-[11px]'}`}>
                  {first.votes} suara ({first.pct}%)
                </div>
              </div>
            </div>

            {/* #3 Bronze */}
            {third ? (
              <div className="flex flex-col items-center">
                <div className="mb-1 inline-flex items-center gap-1 rounded-full border border-amber-500/70 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 sm:text-xs">
                  <Medal className="h-3 w-3" />
                  #{third.rank}
                </div>
                <PlayerAvatar
                  name={third.name}
                  avatarUrl={third.avatarUrl}
                  size={isDisplay ? 'lg' : 'md'}
                  className="border-amber-500"
                />
                <div
                  className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-2xl border-2 border-b-0 border-amber-500/60 bg-amber-600/15 px-1.5 ${
                    isDisplay ? 'min-h-[82px] py-2.5' : 'min-h-[64px] py-2'
                  }`}
                >
                  <div className={`w-full truncate font-extrabold text-white ${isDisplay ? 'text-base' : 'text-xs'}`}>
                    {third.name}
                  </div>
                  <div className="text-[11px] font-bold text-amber-200">
                    {third.votes} suara ({third.pct}%)
                  </div>
                </div>
              </div>
            ) : (
              <div />
            )}
          </div>
        ) : (
          <div className="animate-arcade-glow mx-auto max-w-md rounded-3xl border-2 border-arcade-yellow bg-arcade-bg/90 p-6 shadow-neon-yellow">
            <Crown className="mx-auto mb-2 h-6 w-6 text-arcade-yellow" />
            <PlayerAvatar
              name={first.name}
              avatarUrl={first.avatarUrl}
              size={isDisplay ? 'xl' : 'lg'}
              className="border-arcade-yellow shadow-neon-yellow"
            />
            <div className={`mt-3 font-arcade text-arcade-yellow ${isDisplay ? 'text-3xl' : 'text-xl'}`}>
              {first.name}
            </div>
            <div className="mt-1.5 text-sm font-bold text-white">
              {first.votes} suara (Total {result.totalVotes} vote)
            </div>
          </div>
        )}
      </div>

      {/* Full Ranked Leaderboard */}
      <div className={isDisplay ? 'mx-auto max-w-4xl text-left' : 'text-left'}>
        <div className="mb-2.5 flex items-center justify-between border-b border-arcade-purple/30 pb-1.5">
          <div className="inline-flex items-center gap-1.5 font-arcade text-[10px] text-arcade-blue sm:text-xs">
            <Trophy className="h-3.5 w-3.5 text-arcade-yellow" />
            LEADERBOARD HASIL VOTING
          </div>
          <span className="text-xs font-bold text-white/75">
            Total {result.totalVotes} suara
          </span>
        </div>

        <div
          className={`grid gap-2 ${
            isDisplay && ranked.length > 6 ? 'grid-cols-1 lg:grid-cols-2 lg:gap-2.5' : 'grid-cols-1'
          }`}
        >
          {ranked.map((entry, idx) => (
            <div
              key={entry.playerId}
              className={`animate-slide-up flex items-center gap-2.5 rounded-2xl border p-2.5 sm:gap-3 sm:p-3 ${
                entry.rank === 1
                  ? 'border-arcade-yellow/70 bg-arcade-yellow/10'
                  : 'border-arcade-purple/35 bg-arcade-bg/85'
              }`}
              style={{ animationDelay: `${Math.min(idx, 12) * 60}ms` }}
            >
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ${getRankBadgeClass(
                  entry.rank
                )}`}
              >
                #{entry.rank}
              </span>

              <PlayerAvatar
                name={entry.name}
                avatarUrl={entry.avatarUrl}
                size={isDisplay ? 'md' : 'sm'}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`truncate font-bold text-white ${
                        isDisplay ? 'text-base' : 'text-sm'
                      }`}
                    >
                      {entry.name}
                    </span>
                    {entry.rank === 1 && (
                      <span className="shrink-0 rounded-full bg-arcade-yellow px-1.5 py-0.5 text-[9px] font-extrabold text-arcade-bg">
                        JUARA
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 font-bold text-arcade-yellow ${
                      isDisplay ? 'text-sm' : 'text-xs'
                    }`}
                  >
                    {entry.votes} ({entry.pct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-arcade-surface">
                  <div
                    className={`animate-bar-grow h-full ${
                      entry.rank === 1
                        ? 'bg-gradient-to-r from-arcade-yellow to-amber-300'
                        : 'bg-gradient-to-r from-arcade-purple to-arcade-blue'
                    }`}
                    style={{
                      width: `${Math.max(4, entry.barPct)}%`,
                      animationDelay: `${Math.min(idx, 12) * 60 + 100}ms`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
