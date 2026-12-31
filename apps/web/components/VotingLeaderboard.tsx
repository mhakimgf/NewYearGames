'use client';

import { useEffect, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, Crown, Trophy } from 'lucide-react';
import type { RoundRankingEntry, RoundResultDTO } from '@sipaling/shared';
import { PlayerAvatar } from '@/components/PlayerAvatar';

interface VotingLeaderboardProps {
  result: RoundResultDTO;
  variant: 'display' | 'mobile';
}

interface RankedEntry extends RoundRankingEntry {
  rank: number;
  pct: number;
}

function computeRankedEntries(result: RoundResultDTO): RankedEntry[] {
  const total = Math.max(0, result.totalVotes);
  let prevRank = 1;

  return result.rankings.map((entry, idx) => {
    const rank =
      idx > 0 && result.rankings[idx - 1].votes === entry.votes ? prevRank : idx + 1;
    prevRank = rank;
    const pct = total > 0 ? Math.round((entry.votes / total) * 100) : 0;
    return { ...entry, rank, pct };
  });
}

function getColumnBarGradient(rank: number): string {
  if (rank === 2) {
    return 'bg-gradient-to-t from-sky-600 via-arcade-blue to-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.45)]';
  }
  if (rank === 3) {
    return 'bg-gradient-to-t from-violet-700 via-arcade-purple to-sky-400 shadow-[0_0_14px_rgba(167,139,250,0.4)]';
  }
  return 'bg-gradient-to-t from-indigo-900 via-arcade-purple/80 to-indigo-400';
}

export function VotingLeaderboard({ result, variant }: VotingLeaderboardProps) {
  const isDisplay = variant === 'display';
  const ranked = computeRankedEntries(result);
  const runnerUpsCount = ranked.filter((r) => r.rank > 1).length;

  const [phase, setPhase] = useState<'winner' | 'chart'>('winner');

  useEffect(() => {
    setPhase('winner');
    if (runnerUpsCount === 0) return;

    const timer = setTimeout(() => {
      setPhase('chart');
    }, 3500);

    return () => clearTimeout(timer);
  }, [result.roundId, runnerUpsCount]);

  if (ranked.length === 0) {
    return (
      <div className="mt-6 p-6 text-center">
        <Trophy className="mx-auto h-10 w-10 text-arcade-purple/70" />
        <p className="mt-3 text-base font-bold text-white/80">
          Belum ada vote masuk pada ronde ini.
        </p>
      </div>
    );
  }

  const winners = ranked.filter((r) => r.rank === 1);
  const runnerUps = ranked.filter((r) => r.rank > 1);
  const first = winners[0];

  const yMax = runnerUps.length > 0 ? Math.max(2, runnerUps[0].votes) : 2;
  const yMid = Math.round(yMax / 2);
  const trackHeightClass = isDisplay ? 'h-48 sm:h-56' : 'h-40';

  if (phase === 'winner') {
    return (
      <div className={isDisplay ? 'mt-4 animate-arcade-pop space-y-5' : 'animate-arcade-pop space-y-4'}>
        {/* Phase 1: Borderless Giant PP + Giant Name Winner Spotlight */}
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-arcade-yellow/15 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-arcade-yellow">
            <Crown className="h-3.5 w-3.5" />
            {result.isTie ? 'SERI! PEMENANG BERSAMA' : 'PEMENANG RONDE INI'}
          </div>

          {winners.length === 1 ? (
            <div className="flex flex-col items-center py-2 text-center sm:py-4">
              <div className="relative pt-3">
                <div className="pointer-events-none absolute inset-0 scale-110 rounded-full bg-arcade-yellow/25 blur-2xl" />
                <Crown
                  className={`relative mx-auto -mb-2 animate-bounce text-arcade-yellow drop-shadow ${
                    isDisplay ? 'h-10 w-10 sm:h-12 sm:w-12' : 'h-8 w-8'
                  }`}
                />
                <PlayerAvatar
                  name={first.name}
                  avatarUrl={first.avatarUrl}
                  size={isDisplay ? '4xl' : '3xl'}
                  className="relative border-4 border-arcade-yellow shadow-neon-yellow"
                />
              </div>
              <div
                className={`mt-4 break-words font-arcade leading-tight text-arcade-yellow drop-shadow-[0_0_24px_rgba(255,230,109,0.5)] ${
                  isDisplay ? 'text-4xl sm:text-6xl' : 'text-3xl'
                }`}
              >
                {first.name}
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-arcade-yellow/15 px-4 py-1 text-sm font-extrabold text-white sm:text-base">
                {first.votes} SUARA ({first.pct}%)
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-8 py-2 sm:gap-14 sm:py-4">
              {winners.map((winner) => (
                <div key={winner.playerId} className="flex flex-col items-center gap-2">
                  <div className="relative pt-2">
                    <div className="pointer-events-none absolute inset-0 scale-110 rounded-full bg-arcade-yellow/20 blur-2xl" />
                    <Crown
                      className={`relative mx-auto -mb-1.5 animate-bounce text-arcade-yellow drop-shadow ${
                        isDisplay ? 'h-8 w-8' : 'h-6 w-6'
                      }`}
                    />
                    <PlayerAvatar
                      name={winner.name}
                      avatarUrl={winner.avatarUrl}
                      size={isDisplay ? (winners.length <= 2 ? '3xl' : '2xl') : '2xl'}
                      className="relative border-4 border-arcade-yellow shadow-neon-yellow"
                    />
                  </div>
                  <div
                    className={`mt-2 font-arcade leading-tight text-arcade-yellow drop-shadow-[0_0_20px_rgba(255,230,109,0.45)] ${
                      isDisplay ? 'text-3xl sm:text-5xl' : 'text-xl'
                    }`}
                  >
                    {winner.name}
                  </div>
                  <div className="rounded-full bg-arcade-yellow/15 px-3.5 py-0.5 text-xs font-extrabold text-white sm:text-sm">
                    {winner.votes} suara ({winner.pct}%)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Minimized Chart Pill */}
        <div className="flex justify-center pt-1">
          {runnerUps.length === 0 ? (
            <div className="rounded-full bg-arcade-bg/70 px-4 py-1.5 text-xs font-bold text-arcade-blue sm:text-sm">
              Sapu bersih! 100% suara untuk pemenang!
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPhase('chart')}
              className="pixel-btn mx-auto inline-flex items-center gap-3 rounded-full bg-arcade-bg/70 px-4 py-2 text-xs font-bold text-arcade-blue transition hover:bg-arcade-bg sm:text-sm"
            >
              <BarChart3 className="h-4 w-4 text-arcade-yellow" />
              <span>
                Grafik Voting (#2 - #{runnerUps[runnerUps.length - 1].rank})
              </span>
              <span className="inline-flex h-3.5 items-end gap-0.5" aria-hidden="true">
                <span className="h-3.5 w-1 rounded-t bg-arcade-blue" />
                <span className="h-2.5 w-1 rounded-t bg-arcade-purple" />
                <span className="h-1.5 w-1 rounded-t bg-indigo-400" />
              </span>
              <span className="inline-flex items-center gap-0.5 text-arcade-yellow">
                Buka Grafik
                <ChevronUp className="h-3.5 w-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  /* Phase 2: Minimized Winner Strip + Full Borderless Skewed-Right Bar Chart */
  return (
    <div className={isDisplay ? 'mt-3 animate-arcade-pop space-y-4' : 'animate-arcade-pop space-y-4'}>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setPhase('winner')}
          className="pixel-btn mx-auto inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full bg-arcade-yellow/15 px-4 py-1.5 transition hover:bg-arcade-yellow/25 sm:px-5 sm:py-2"
        >
          <Crown className="h-4 w-4 shrink-0 text-arcade-yellow" />
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-arcade-yellow sm:text-xs">
            JUARA #1
          </span>
          <span className="flex -space-x-1.5">
            {winners.slice(0, 3).map((w) => (
              <PlayerAvatar
                key={w.playerId}
                name={w.name}
                avatarUrl={w.avatarUrl}
                size="sm"
                className="border-arcade-yellow ring-2 ring-arcade-bg"
                decorative
              />
            ))}
          </span>
          <span className="text-sm font-extrabold text-white sm:text-base">
            {winners.map((w) => w.name).join(' & ')}
          </span>
          <span className="rounded-full bg-arcade-bg/75 px-2.5 py-0.5 text-[11px] font-bold text-arcade-yellow sm:text-xs">
            {first.votes} suara ({first.pct}%)
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-white/70">
            Lihat Pemenang
            <ChevronDown className="h-3 w-3" />
          </span>
        </button>
      </div>

      {/* Expanded Borderless Skewed-Right Vertical Column Bar Chart */}
      <div className={isDisplay ? 'mx-auto max-w-4xl text-left' : 'text-left'}>
        <div className="mb-2 flex items-center justify-between border-b border-arcade-purple/30 pb-1.5">
          <div className="inline-flex items-center gap-1.5 font-arcade text-[10px] text-arcade-blue sm:text-xs">
            <BarChart3 className="h-3.5 w-3.5 text-arcade-yellow" />
            GRAFIK LEADERBOARD (#2 KE KANAN)
          </div>
          <span className="text-xs font-bold text-white/75">
            Total {result.totalVotes} suara
          </span>
        </div>

        <div className="px-1 py-2 sm:px-2">
          <div className="flex items-start gap-2">
            {/* Left Y-axis ticks aligned 1:1 with horizontal gridlines */}
            <div
              className={`mt-6 flex w-6 shrink-0 flex-col justify-between pr-1.5 text-right text-[10px] font-bold text-white/45 sm:w-8 sm:text-xs ${trackHeightClass}`}
            >
              <span>{yMax}</span>
              <span>{yMid}</span>
              <span>0</span>
            </div>

            {/* Scrollable bar columns */}
            <div className="flex-1 overflow-x-auto pb-1">
              <div className="relative min-w-full w-max">
                <div
                  className={`pointer-events-none absolute inset-x-0 top-6 ${trackHeightClass}`}
                >
                  <div className="absolute inset-x-0 top-0 border-t border-white/10" />
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/10" />
                  <div className="absolute inset-x-0 bottom-0 border-b-2 border-arcade-purple/60" />
                </div>

                <div className="relative z-10 flex items-end justify-around gap-2 px-2 sm:gap-4">
                  {runnerUps.map((entry, idx) => {
                    const heightPct = Math.max(
                      8,
                      Math.round((entry.votes / yMax) * 100)
                    );
                    return (
                      <div
                        key={entry.playerId}
                        className="flex min-w-[64px] max-w-[120px] flex-1 flex-col items-center sm:min-w-[88px]"
                      >
                        <div className={`relative mt-6 w-full ${trackHeightClass}`}>
                          <div
                            className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center leading-none"
                            style={{ bottom: `calc(${heightPct}% + 5px)` }}
                          >
                            <span className="text-xs font-extrabold text-arcade-yellow sm:text-sm">
                              {entry.votes}
                            </span>
                            {isDisplay && (
                              <span className="ml-1 text-[10px] font-semibold text-white/65">
                                ({entry.pct}%)
                              </span>
                            )}
                          </div>
                          <div
                            className={`animate-bar-grow-y absolute inset-x-0 bottom-0 mx-auto w-10 rounded-t-xl sm:w-16 ${getColumnBarGradient(
                              entry.rank
                            )}`}
                            style={{
                              height: `${heightPct}%`,
                              animationDelay: `${Math.min(idx, 12) * 55}ms`,
                            }}
                          />
                        </div>

                        <div className="mt-2 flex w-full flex-col items-center gap-1 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <span className="rounded bg-arcade-surface px-1.5 py-0.5 text-[10px] font-extrabold text-arcade-blue sm:text-xs">
                              #{entry.rank}
                            </span>
                            <PlayerAvatar
                              name={entry.name}
                              avatarUrl={entry.avatarUrl}
                              size={isDisplay ? 'md' : 'sm'}
                              decorative
                            />
                          </div>
                          <span className="w-full truncate text-xs font-bold text-white sm:text-sm">
                            {entry.name}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
