'use client';

import { useState } from 'react';
import { Play, SkipForward, Swords } from 'lucide-react';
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
      <section className="pixel-card space-y-4 rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-arcade text-sm text-arcade-blue">KONTROL GAME ANJING</h2>
          <Swords className="h-5 w-5 text-arcade-yellow" />
        </div>

        {round && (
          <div className="rounded-2xl border border-arcade-purple/40 bg-arcade-bg/85 p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-xs font-bold text-arcade-blue">
              <span>RONDE {round.roundNumber}</span>
              <span>FASE: {round.status}</span>
            </div>
            <div>
              Pembuat Pertanyaan: <span className="font-bold text-arcade-yellow">{round.askerName}</span>
            </div>
            {round.answererName && (
              <div>
                Penjawab: <span className="font-bold text-arcade-blue">{round.answererName}</span>
              </div>
            )}
            {round.answerTargetPlayerName && (
              <div>
                Jawaban B: <span className="font-bold text-white">{round.answerTargetPlayerName}</span>
              </div>
            )}
            {round.challengerName && (
              <div>
                Duel Suit: <span className="font-bold text-arcade-yellow">{round.challengerName}</span> vs{' '}
                <span className="font-bold text-arcade-blue">{round.answererName}</span> (Percobaan #
                {round.suitAttempt})
              </div>
            )}
            {round.status === 'ENDED_REVEALED' && round.revealedQuestionText && (
              <div className="rounded-xl border border-arcade-yellow/40 bg-arcade-surface p-2 text-xs text-arcade-yellow">
                Pertanyaan Terbuka: {round.revealedQuestionText}
              </div>
            )}
          </div>
        )}

        {!isRoundInFlight ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-white/70">
                Pembuat Pertanyaan Berikutnya (Opsional Override)
              </label>
              <select
                value={overrideAskerId}
                onChange={(e) => setOverrideAskerId(e.target.value)}
                className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg px-3 py-2 text-sm text-white focus:outline-none"
              >
                <option value="">
                  {anjing.nextAskerName
                    ? `Otomatis: ${anjing.nextAskerName} (Penjawab Ronde Sebelumnya)`
                    : 'Otomatis: Acak dari Pemain Paling Sedikit Bertanya'}
                </option>
                {state.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.isConnected ? '(Online)' : p.isClaimed ? '(Offline)' : '(Belum Join)'}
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
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3 text-sm font-extrabold text-arcade-bg shadow-neon-yellow"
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
            className="pixel-btn flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/60 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
          >
            <SkipForward className="h-4 w-4" />
            Skip Ronde Ini (Jika Stuck)
          </button>
        )}
      </section>

      <section className="pixel-card space-y-3 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-arcade text-xs text-arcade-yellow">
            TRACKER PEMBUAT PERTANYAAN (URUT PALING SEDIKIT)
          </h3>
          <span className="text-xs font-bold text-emerald-300">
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
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-arcade-bg/80 text-white/80'
                }`}
              >
                <span className="truncate">{stat.name}</span>
                <span className={isLeast ? 'text-arcade-yellow' : 'text-white/60'}>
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
