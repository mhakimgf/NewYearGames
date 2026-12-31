'use client';

import { useState } from 'react';
import { Flame, Play, SkipForward, Swords } from 'lucide-react';
import { SOCKET_EVENTS, type AnjingStateDTO, type RoomStateDTO } from '@sipaling/shared';

interface AnjingHostPanelProps {
  state: RoomStateDTO;
  anjing: AnjingStateDTO;
  actionLoading: boolean;
  onRunSocketAction: (event: string, payload?: unknown) => Promise<void>;
}

export function AnjingHostPanel({
  state,
  anjing,
  actionLoading,
  onRunSocketAction,
}: AnjingHostPanelProps) {
  const [overrideAskerId, setOverrideAskerId] = useState<string>('');
  const round = anjing.activeRound;
  const isRoundInFlight =
    round &&
    ['WRITING_QUESTION', 'WAITING_ANSWER', 'CHALLENGE_OPEN', 'SUIT_DUEL'].includes(round.status);

  return (
    <div className="space-y-6">
      <section className="danger-card overflow-hidden rounded-3xl">
        <div className="danger-stripe h-2 w-full" />
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-arcade text-sm text-red-400">
              <Flame className="h-4 w-4 text-orange-400" />
              KONTROL GAME ANJING
            </h2>
            <Swords className="h-5 w-5 text-red-400" />
          </div>

          {round && (
            <div className="space-y-2 rounded-2xl border border-red-500/45 bg-danger-bg/90 p-4 text-sm">
              <div className="flex items-center justify-between text-xs font-bold text-orange-300">
                <span>RONDE {round.roundNumber}</span>
                <span>FASE: {round.status}</span>
              </div>
              <div>
                Pembuat Pertanyaan:{' '}
                <span className="font-bold text-red-400">{round.askerName}</span>
              </div>
              {round.answererName && (
                <div>
                  Penjawab: <span className="font-bold text-orange-300">{round.answererName}</span>
                </div>
              )}
              {round.answerTargetPlayerName && (
                <div>
                  Jawaban B: <span className="font-bold text-white">{round.answerTargetPlayerName}</span>
                </div>
              )}
              {round.challengerName && (
                <div>
                  Duel Suit:{' '}
                  <span className="font-bold text-red-400">
                    {round.challengerName} ({round.challengerSuitWins})
                  </span>{' '}
                  vs{' '}
                  <span className="font-bold text-orange-300">
                    {round.answererName} ({round.answererSuitWins})
                  </span>{' '}
                  | Target {round.suitTargetWins} (Suit #{round.suitAttempt})
                </div>
              )}
              {round.status === 'ENDED_REVEALED' && round.revealedQuestionText && (
                <div className="rounded-xl border border-red-500/50 bg-danger-surface p-2.5 text-xs text-red-200">
                  Pertanyaan Terbuka: {round.revealedQuestionText}
                </div>
              )}
            </div>
          )}

          {!isRoundInFlight ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-red-200/75">
                  Pembuat Pertanyaan Berikutnya (Opsional Override)
                </label>
                <select
                  value={overrideAskerId}
                  onChange={(e) => setOverrideAskerId(e.target.value)}
                  className="w-full rounded-xl border border-red-500/45 bg-danger-bg px-3 py-2 text-sm text-white focus:border-red-400 focus:outline-none"
                >
                  <option value="">
                    {anjing.nextAskerName
                      ? `Otomatis: ${anjing.nextAskerName} (Penjawab Ronde Sebelumnya)`
                      : 'Otomatis: Acak dari Pemain Paling Sedikit Bertanya'}
                  </option>
                  {(state.players.some((p) => p.isClaimed)
                    ? state.players.filter((p) => p.isClaimed)
                    : state.players
                  ).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.isConnected ? '(Online)' : '(Offline)'}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() =>
                  void onRunSocketAction(
                    round ? SOCKET_EVENTS.ANJING_NEXT_ROUND : SOCKET_EVENTS.ANJING_START_ROUND,
                    overrideAskerId ? { askerPlayerId: overrideAskerId } : {}
                  ).then(() => setOverrideAskerId(''))
                }
                className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500"
              >
                <Play className="h-4 w-4" />
                {round ? 'MULAI RONDE BERIKUTNYA' : 'MULAI RONDE 1 GAME ANJING'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => void onRunSocketAction(SOCKET_EVENTS.ANJING_SKIP_ROUND)}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-xl border border-red-400/60 bg-red-950/60 py-2.5 text-xs font-bold text-red-200 hover:bg-red-800/50"
            >
              <SkipForward className="h-4 w-4" />
              Skip Ronde Ini (Jika Stuck)
            </button>
          )}
        </div>
      </section>

      <section className="danger-card space-y-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-arcade text-xs text-red-400">
            TRACKER PEMBUAT PERTANYAAN (URUT PALING SEDIKIT)
          </h3>
          <span className="text-xs font-bold text-orange-300">
            Minimum saat ini: {anjing.minAskCount}x
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {anjing.askerStats.map((stat) => {
            const isLeast = anjing.leastAskerIds.includes(stat.playerId);
            return (
              <div
                key={stat.playerId}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                  isLeast
                    ? 'border-orange-400/60 bg-orange-500/15 text-orange-200'
                    : 'border-red-500/25 bg-danger-bg/85 text-red-100/80'
                }`}
              >
                <span className="truncate">{stat.name}</span>
                <span className={isLeast ? 'text-red-400' : 'text-red-200/60'}>
                  {stat.askCount}x
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
