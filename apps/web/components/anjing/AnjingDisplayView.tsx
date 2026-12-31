'use client';

import { useEffect } from 'react';
import { Eye, Flame, Lock, Shield, Sparkles, Swords } from 'lucide-react';
import type { AnjingStateDTO } from '@sipaling/shared';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { playSuitDraw, playSuitWin, playVotingClosed } from '@/lib/sfx';

interface AnjingDisplayViewProps {
  anjing: AnjingStateDTO;
}

export function AnjingDisplayView({ anjing }: AnjingDisplayViewProps) {
  const round = anjing.activeRound;

  useEffect(() => {
    if (!round) return;
    if (round.lastSuitOutcome === 'DRAW' && round.status === 'SUIT_DUEL') {
      playSuitDraw();
    } else if (round.status === 'ENDED_REVEALED') {
      playSuitWin();
    } else if (round.status === 'ENDED_SECRET') {
      playVotingClosed();
    }
  }, [round?.id, round?.status, round?.suitAttempt, round?.lastSuitOutcome]);

  const leastAskers = anjing.askerStats.filter((s) =>
    anjing.leastAskerIds.includes(s.playerId)
  );

  return (
    <section className="flex flex-1 flex-col justify-between gap-6">
      <ConfettiBurst
        trigger={round?.status === 'ENDED_REVEALED' ? `anjing_display_${round.id}` : null}
      />

      {!round ? (
        <div className="pixel-card flex flex-1 flex-col items-center justify-center rounded-3xl p-10 text-center">
          <Swords className="h-14 w-14 text-arcade-blue animate-pulse" />
          <h2 className="mt-4 font-arcade text-2xl text-arcade-yellow sm:text-3xl">
            GAME ANJING SIAP DIMULAI!
          </h2>
          <p className="mt-3 text-lg text-white/80">
            Menunggu host memulai ronde pertama...
          </p>
        </div>
      ) : (
        <div className="pixel-card flex flex-1 flex-col justify-center rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-arcade-blue/50 bg-arcade-bg px-4 py-1.5 text-sm font-bold uppercase tracking-widest text-arcade-blue">
            Game Anjing | Ronde {round.roundNumber}
          </div>

          <div className="mt-4 text-lg font-bold text-arcade-purple">
            Pembuat Pertanyaan: <span className="text-arcade-yellow">{round.askerName}</span>
            {round.answererName && (
              <>
                {' '}
                -&gt; Penjawab: <span className="text-arcade-blue">{round.answererName}</span>
              </>
            )}
          </div>

          {round.status === 'WRITING_QUESTION' && (
            <div className="mt-10 space-y-4">
              <Lock className="mx-auto h-14 w-14 text-arcade-yellow animate-pulse" />
              <div className="font-arcade text-2xl text-arcade-yellow sm:text-3xl">
                {round.askerName.toUpperCase()} SEDANG MEMBUAT PERTANYAAN RAHASIA...
              </div>
              <p className="text-lg text-white/75">
                Pertanyaan akan dikirim secara rahasia hanya kepada penjawab yang dipilih!
              </p>
            </div>
          )}

          {round.status === 'WAITING_ANSWER' && (
            <div className="mt-10 space-y-4">
              <Sparkles className="mx-auto h-14 w-14 text-arcade-blue animate-pulse" />
              <div className="font-arcade text-2xl text-arcade-blue sm:text-3xl">
                {round.answererName?.toUpperCase()} SEDANG MEMILIH JAWABAN...
              </div>
              <p className="text-lg text-white/75">
                Hanya {round.askerName} dan {round.answererName} yang mengetahui pertanyaannya!
              </p>
            </div>
          )}

          {round.status === 'CHALLENGE_OPEN' && (
            <div className="mt-8 space-y-6">
              <div className="text-lg font-bold uppercase tracking-widest text-arcade-blue">
                {round.answererName} Menjawab...
              </div>
              <div className="animate-arcade-pop mx-auto max-w-2xl rounded-3xl border-2 border-arcade-yellow bg-arcade-bg/90 p-6 font-arcade text-4xl text-arcade-yellow shadow-neon-yellow sm:text-5xl">
                {round.answerTargetPlayerName}
              </div>

              <div className="mx-auto max-w-2xl rounded-2xl border border-arcade-purple/40 bg-arcade-bg/80 p-4">
                <div className="flex items-center justify-center gap-2 text-base font-bold text-white">
                  <Flame className="h-5 w-5 text-arcade-blue" />
                  Tantangan Suit Dibuka!
                </div>
                <p className="mt-1 text-sm text-white/75">
                  Pemain lain bisa menantang {round.answererName} di HP masing-masing, atau{' '}
                  {round.askerName} langsung menentukan duel Suit!
                </p>
                {round.challenges.filter((c) => c.status === 'PENDING').length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {round.challenges
                      .filter((c) => c.status === 'PENDING')
                      .map((c) => (
                        <span
                          key={c.id}
                          className="rounded-full border border-arcade-blue bg-arcade-blue/20 px-3 py-1 text-xs font-bold text-arcade-blue"
                        >
                          Penantang: {c.requesterName}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {round.status === 'SUIT_DUEL' && (
            <div className="mt-8 space-y-6">
              <div className="text-base font-bold uppercase tracking-widest text-arcade-blue">
                DUEL SUIT (PERCOBAAN #{round.suitAttempt})
              </div>
              <div className="text-lg font-bold text-white">
                Jawaban {round.answererName}:{' '}
                <span className="text-arcade-yellow">{round.answerTargetPlayerName}</span>
              </div>

              {round.lastSuitOutcome === 'DRAW' && (
                <div className="mx-auto max-w-lg rounded-2xl border border-amber-400 bg-amber-500/20 px-4 py-2 font-bold text-amber-200">
                  SERI! ({round.lastChallengerChoice} vs {round.lastAnswererChoice}) - Ulangi Suit!
                </div>
              )}

              <div className="mx-auto grid max-w-3xl grid-cols-3 items-center gap-4">
                <div className="rounded-2xl border-2 border-arcade-blue bg-arcade-bg p-5">
                  <div className="text-xs uppercase text-arcade-blue">Penantang</div>
                  <div className="mt-1 font-arcade text-xl text-white">{round.challengerName}</div>
                  <div className="mt-3 text-xs font-bold text-emerald-300">
                    {round.challengerPicked ? 'SUDAH KUNCI PILIHAN' : 'Memilih...'}
                  </div>
                </div>
                <div className="font-arcade text-3xl text-arcade-yellow">VS</div>
                <div className="rounded-2xl border-2 border-arcade-purple bg-arcade-bg p-5">
                  <div className="text-xs uppercase text-arcade-purple">Penjawab</div>
                  <div className="mt-1 font-arcade text-xl text-white">{round.answererName}</div>
                  <div className="mt-3 text-xs font-bold text-emerald-300">
                    {round.answererPicked ? 'SUDAH KUNCI PILIHAN' : 'Memilih...'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {(round.status === 'ENDED_SECRET' || round.status === 'ENDED_REVEALED') && (
            <div className="mt-8 animate-arcade-pop space-y-6">
              <div className="text-lg font-bold text-white/80">
                {round.challengerName} ({round.lastChallengerChoice}) vs {round.answererName} (
                {round.lastAnswererChoice})
              </div>

              {round.status === 'ENDED_SECRET' ? (
                <div className="mx-auto max-w-3xl rounded-3xl border-2 border-emerald-400 bg-arcade-bg/90 p-8">
                  <Shield className="mx-auto h-14 w-14 text-emerald-400" />
                  <div className="mt-3 font-arcade text-2xl text-emerald-300 sm:text-4xl">
                    {round.answererName?.toUpperCase()} MENANG!
                  </div>
                  <p className="mt-3 text-xl font-bold text-white">
                    PERTANYAAN TETAP RAHASIA!
                  </p>
                  <p className="mt-2 text-base text-arcade-blue">
                    Jawaban: {round.answerTargetPlayerName}
                  </p>
                </div>
              ) : (
                <div className="animate-arcade-glow mx-auto max-w-3xl rounded-3xl border-2 border-arcade-yellow bg-arcade-bg/90 p-8 shadow-neon-yellow">
                  <Eye className="mx-auto h-14 w-14 text-arcade-yellow" />
                  <div className="mt-3 font-arcade text-xl text-arcade-yellow sm:text-3xl">
                    {round.challengerName?.toUpperCase()} MENANG! PERTANYAAN TERBONGKAR!
                  </div>
                  <div className="mt-4 text-3xl font-extrabold text-white sm:text-4xl">
                    &ldquo;{round.revealedQuestionText}&rdquo;
                  </div>
                  <div className="mt-3 text-xl font-bold text-arcade-blue">
                    Jawaban {round.answererName}: {round.answerTargetPlayerName}
                  </div>
                </div>
              )}

              <div className="text-base font-bold text-arcade-yellow">
                Ronde Berikutnya: {anjing.nextAskerName} Membuat Pertanyaan!
              </div>
            </div>
          )}
        </div>
      )}

      {/* Least-Asker Fairness Bar */}
      <div className="pixel-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-arcade-blue">
            Paling Sedikit Membuat Pertanyaan ({anjing.minAskCount}x):
          </span>
          <span className="text-white/70">Total Ronde Selesai: {anjing.completedRoundsCount}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {leastAskers.map((s) => (
            <span
              key={s.playerId}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-200"
            >
              {s.name} ({s.askCount}x)
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
