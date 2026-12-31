'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle, Eye, Flame, Lock, Shield, Swords } from 'lucide-react';
import type { AnjingStateDTO, PlayerPublic } from '@sipaling/shared';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import {
  playAskerTurn,
  playChallengerStepUp,
  playDangerAlarm,
  playDangerStart,
  playDuelStart,
  playFighterLocked,
  playNextAskerPass,
  playQuestionExposed,
  playSecretKept,
  playSecretSent,
  playSuitDraw,
  playSuitPoint,
} from '@/lib/sfx';

interface AnjingDisplayViewProps {
  anjing: AnjingStateDTO;
  players?: PlayerPublic[];
}

export function AnjingDisplayView({ anjing, players = [] }: AnjingDisplayViewProps) {
  const round = anjing.activeRound;
  const lastTransitionRef = useRef<string>('');
  const prevPendingCountRef = useRef<number>(0);
  const enteredRef = useRef<boolean>(false);
  const prevLocksRef = useRef<{ id: string; attempt: number; c: boolean; a: boolean }>({
    id: '',
    attempt: 0,
    c: false,
    a: false,
  });

  useEffect(() => {
    if (!round) {
      if (!enteredRef.current) {
        enteredRef.current = true;
        playDangerStart();
      }
      return;
    }
    enteredRef.current = true;

    const key = `${round.id}_${round.status}_${round.suitAttempt}_${round.challengerSuitWins}_${round.answererSuitWins}_${round.lastSuitOutcome ?? ''}`;
    if (lastTransitionRef.current !== key) {
      lastTransitionRef.current = key;
      prevPendingCountRef.current = round.challenges.filter((c) => c.status === 'PENDING').length;

      if (round.status === 'WRITING_QUESTION') {
        if (round.roundNumber >= 2) playNextAskerPass();
        playAskerTurn();
      } else if (round.status === 'WAITING_ANSWER') {
        playSecretSent();
      } else if (round.status === 'CHALLENGE_OPEN') {
        playDangerAlarm();
      } else if (round.status === 'SUIT_DUEL') {
        if (round.suitAttempt === 1) {
          playDuelStart();
        } else if (round.lastSuitOutcome === 'DRAW') {
          playSuitDraw();
        } else if (round.lastSuitOutcome === 'CHALLENGER_WON') {
          playSuitPoint(
            'CHALLENGER',
            round.challengerSuitWins >= round.suitTargetWins - 1
          );
        } else if (round.lastSuitOutcome === 'ANSWERER_WON') {
          playSuitPoint(
            'ANSWERER',
            round.answererSuitWins >= round.suitTargetWins - 1
          );
        }
      } else if (round.status === 'ENDED_SECRET') {
        playSecretKept();
      } else if (round.status === 'ENDED_REVEALED') {
        playQuestionExposed();
      }
    } else {
      const pendingCount = round.challenges.filter((c) => c.status === 'PENDING').length;
      if (pendingCount > prevPendingCountRef.current && round.status === 'CHALLENGE_OPEN') {
        playChallengerStepUp();
      }
      prevPendingCountRef.current = pendingCount;
    }

    if (round.status === 'SUIT_DUEL') {
      const prev = prevLocksRef.current;
      if (prev.id === round.id && prev.attempt === round.suitAttempt) {
        if ((!prev.c && round.challengerPicked) || (!prev.a && round.answererPicked)) {
          playFighterLocked();
        }
      }
      prevLocksRef.current = {
        id: round.id,
        attempt: round.suitAttempt,
        c: round.challengerPicked,
        a: round.answererPicked,
      };
    }
  }, [round]);

  const leastAskers = anjing.askerStats.filter((s) =>
    anjing.leastAskerIds.includes(s.playerId)
  );

  return (
    <section className="flex flex-1 flex-col justify-between gap-6">
      <ConfettiBurst
        trigger={round?.status === 'ENDED_REVEALED' ? `anjing_display_${round.id}` : null}
        theme="danger"
      />

      {!round ? (
        <div className="danger-card flex flex-1 flex-col overflow-hidden rounded-3xl">
          <div className="danger-stripe h-2.5 w-full" />
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <AlertTriangle className="h-14 w-14 text-red-500 animate-pulse" />
            <h2 className="mt-4 font-arcade text-2xl text-red-400 sm:text-3xl">
              GAME ANJING SIAP DIMULAI!
            </h2>
            <p className="mt-3 text-lg text-red-100/80">
              Mode berbahaya aktif. Menunggu host memulai ronde pertama...
            </p>
          </div>
        </div>
      ) : (
        <div className="danger-card flex flex-1 flex-col overflow-hidden rounded-3xl">
          <div className="danger-stripe h-2.5 w-full" />
          <div className="flex flex-1 flex-col justify-center p-8 text-center sm:p-10">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-red-500/60 bg-danger-bg px-4 py-1.5 text-sm font-bold uppercase tracking-widest text-red-400">
              <Flame className="h-4 w-4 text-orange-400" />
              Game Anjing | Ronde {round.roundNumber}
            </div>

            <div className="mt-4 text-lg font-bold text-red-200/80">
              Pembuat Pertanyaan: <span className="text-orange-300">{round.askerName}</span>
              {round.answererName && (
                <>
                  {' '}
                  -&gt; Penjawab: <span className="text-red-400">{round.answererName}</span>
                </>
              )}
            </div>

            {round.status === 'WRITING_QUESTION' && (
              <div className="mt-10 space-y-4">
                <Lock className="mx-auto h-14 w-14 text-red-500 animate-pulse" />
                <div className="font-arcade text-2xl text-red-400 sm:text-3xl">
                  {round.askerName.toUpperCase()} SEDANG MERACIK PERTANYAAN...
                </div>
                <p className="text-lg text-red-100/75">
                  Pertanyaan rahasia akan dikirim langsung ke penjawab yang ditunjuk!
                </p>
              </div>
            )}

            {round.status === 'WAITING_ANSWER' && (
              <div className="mt-10 space-y-4">
                <AlertTriangle className="mx-auto h-14 w-14 text-orange-400 animate-pulse" />
                <div className="font-arcade text-2xl text-orange-300 sm:text-3xl">
                  {round.answererName?.toUpperCase()} SEDANG MEMILIH TARGET...
                </div>
                <p className="text-lg text-red-100/75">
                  Hanya {round.askerName} dan {round.answererName} yang mengetahui pertanyaannya!
                </p>
              </div>
            )}

            {round.status === 'CHALLENGE_OPEN' && (
              <div className="mt-8 space-y-6">
                <div className="text-lg font-bold uppercase tracking-widest text-orange-300">
                  {round.answererName} Menjawab...
                </div>
                <div className="animate-arcade-pop animate-danger-glow animate-shake mx-auto max-w-2xl rounded-3xl border-2 border-red-500 bg-danger-bg p-6 font-arcade text-4xl text-red-400 sm:text-5xl">
                  {round.answerTargetPlayerName}
                </div>

                <div className="mx-auto max-w-2xl rounded-2xl border border-red-500/45 bg-danger-bg/90 p-4">
                  <div className="flex items-center justify-center gap-2 text-base font-bold text-white">
                    <Flame className="h-5 w-5 text-red-500" />
                    Tantangan Suit Dibuka!
                  </div>
                  <p className="mt-1 text-sm text-red-100/75">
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
                            className="animate-arcade-pop rounded-full border border-orange-400 bg-orange-500/20 px-3 py-1 text-xs font-bold text-orange-200"
                          >
                            Penantang: {c.requesterName}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {round.status === 'SUIT_DUEL' && (() => {
              const isMatchPoint =
                Math.max(round.challengerSuitWins, round.answererSuitWins) >=
                round.suitTargetWins - 1;
              return (
              <div className="mt-8 space-y-6">
                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-sm font-extrabold uppercase tracking-widest ${
                    isMatchPoint
                      ? 'border-red-400 bg-red-600/35 text-orange-200 animate-pulse'
                      : 'border-red-500/60 bg-red-600/20 text-orange-300'
                  }`}
                >
                  {isMatchPoint
                    ? `MATCH POINT! MENANG ${round.suitTargetWins} DULUAN (SUIT #${round.suitAttempt})`
                    : `DUEL SUIT - MENANG ${round.suitTargetWins} DULUAN (SUIT #${round.suitAttempt})`}
                </div>
                <div className="text-lg font-bold text-white">
                  Jawaban {round.answererName}:{' '}
                  <span className="text-red-400">{round.answerTargetPlayerName}</span>
                </div>

                {round.suitAttempt >= 2 && round.lastSuitOutcome === 'DRAW' && (
                  <div className="animate-shake mx-auto max-w-lg rounded-2xl border border-orange-400 bg-orange-500/20 px-4 py-2 font-bold text-orange-200">
                    SERI! ({round.lastChallengerChoice} vs {round.lastAnswererChoice}) - Ulangi Suit!
                  </div>
                )}
                {round.suitAttempt >= 2 && round.lastSuitOutcome === 'CHALLENGER_WON' && (
                  <div className="animate-arcade-pop mx-auto max-w-xl rounded-2xl border border-red-400 bg-red-600/25 px-4 py-2 font-bold text-red-200">
                    POIN UNTUK {round.challengerName?.toUpperCase()}! ({round.lastChallengerChoice} kalahkan {round.lastAnswererChoice})
                  </div>
                )}
                {round.suitAttempt >= 2 && round.lastSuitOutcome === 'ANSWERER_WON' && (
                  <div className="animate-arcade-pop mx-auto max-w-xl rounded-2xl border border-emerald-400 bg-emerald-500/20 px-4 py-2 font-bold text-emerald-200">
                    POIN UNTUK {round.answererName?.toUpperCase()}! ({round.lastAnswererChoice} kalahkan {round.lastChallengerChoice})
                  </div>
                )}

                <div className="mx-auto grid max-w-3xl grid-cols-3 items-center gap-4">
                  <div className="animate-clash-left flex flex-col items-center rounded-2xl border-2 border-red-500 bg-danger-bg p-5 shadow-danger-red">
                    <div className="text-xs uppercase text-red-400">Penantang</div>
                    <PlayerAvatar
                      name={round.challengerName ?? 'P'}
                      avatarUrl={players.find((p) => p.id === round.challengerPlayerId)?.avatarUrl}
                      size="lg"
                      className="mt-2 border-red-400"
                    />
                    <div className="mt-2 font-arcade text-xl text-white">
                      {round.challengerName}
                    </div>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      {Array.from({ length: round.suitTargetWins }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-3.5 w-3.5 rounded-full border ${
                            idx < round.challengerSuitWins
                              ? 'border-red-300 bg-red-500 shadow-danger-red'
                              : 'border-red-500/40 bg-danger-surface'
                          }`}
                        />
                      ))}
                      <span className="ml-1 font-arcade text-base text-red-300">
                        {round.challengerSuitWins}/{round.suitTargetWins}
                      </span>
                    </div>
                    <div className="mt-3 text-xs font-bold text-orange-300">
                      {round.challengerPicked ? 'SUDAH KUNCI PILIHAN' : 'Memilih...'}
                    </div>
                  </div>
                  <div className="animate-heartbeat flex flex-col items-center gap-1.5">
                    <Swords className="h-8 w-8 text-red-500" />
                    <div className="font-arcade text-3xl text-red-400">VS</div>
                    <div className="rounded-xl border border-red-500/50 bg-danger-bg px-3 py-1 font-arcade text-lg text-white">
                      {round.challengerSuitWins} - {round.answererSuitWins}
                    </div>
                  </div>
                  <div className="animate-clash-right flex flex-col items-center rounded-2xl border-2 border-orange-500 bg-danger-bg p-5">
                    <div className="text-xs uppercase text-orange-300">Penjawab</div>
                    <PlayerAvatar
                      name={round.answererName ?? 'P'}
                      avatarUrl={players.find((p) => p.id === round.answererPlayerId)?.avatarUrl}
                      size="lg"
                      className="mt-2 border-orange-400"
                    />
                    <div className="mt-2 font-arcade text-xl text-white">
                      {round.answererName}
                    </div>
                    <div className="mt-3 flex items-center justify-center gap-2">
                      {Array.from({ length: round.suitTargetWins }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-3.5 w-3.5 rounded-full border ${
                            idx < round.answererSuitWins
                              ? 'border-emerald-300 bg-emerald-400'
                              : 'border-orange-400/40 bg-danger-surface'
                          }`}
                        />
                      ))}
                      <span className="ml-1 font-arcade text-base text-orange-200">
                        {round.answererSuitWins}/{round.suitTargetWins}
                      </span>
                    </div>
                    <div className="mt-3 text-xs font-bold text-orange-300">
                      {round.answererPicked ? 'SUDAH KUNCI PILIHAN' : 'Memilih...'}
                    </div>
                  </div>
                </div>
              </div>
              );
            })()}

            {(round.status === 'ENDED_SECRET' || round.status === 'ENDED_REVEALED') && (
              <div className="mt-8 animate-arcade-pop space-y-6">
                <div className="text-lg font-bold text-red-100/85">
                  Skor Akhir Suit: {round.challengerName} {round.challengerSuitWins} -{' '}
                  {round.answererSuitWins} {round.answererName} | Terakhir:{' '}
                  {round.lastChallengerChoice} vs {round.lastAnswererChoice}
                </div>

                {round.status === 'ENDED_SECRET' ? (
                  <div className="mx-auto max-w-3xl rounded-3xl border-2 border-emerald-400/80 bg-danger-bg/95 p-8">
                    <Shield className="mx-auto h-14 w-14 text-emerald-400" />
                    <div className="mt-3 font-arcade text-2xl text-emerald-300 sm:text-4xl">
                      {round.answererName?.toUpperCase()} SELAMAT!
                    </div>
                    <p className="mt-3 text-xl font-bold text-white">
                      PERTANYAAN TETAP RAHASIA!
                    </p>
                    <p className="mt-2 text-base text-red-200/80">
                      Jawaban: {round.answerTargetPlayerName}
                    </p>
                  </div>
                ) : (
                  <div className="animate-shake animate-danger-glow mx-auto max-w-3xl rounded-3xl border-2 border-red-500 bg-danger-bg p-8">
                    <Eye className="mx-auto h-14 w-14 text-red-400" />
                    <div className="mt-3 font-arcade text-xl text-red-400 sm:text-3xl">
                      TERBONGKAR! {round.challengerName?.toUpperCase()} MENANG!
                    </div>
                    <div className="mt-4 text-3xl font-extrabold text-white sm:text-4xl">
                      &ldquo;{round.revealedQuestionText}&rdquo;
                    </div>
                    <div className="mt-3 text-xl font-bold text-orange-300">
                      Jawaban {round.answererName}: {round.answerTargetPlayerName}
                    </div>
                  </div>
                )}

                <div className="text-base font-bold text-orange-300">
                  Ronde Berikutnya: {anjing.nextAskerName} Membuat Pertanyaan!
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Least-Asker Fairness Bar */}
      <div className="danger-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-red-400">
            Paling Sedikit Membuat Pertanyaan ({anjing.minAskCount}x):
          </span>
          <span className="text-red-200/75">
            Total Ronde Selesai: {anjing.completedRoundsCount}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {leastAskers.map((s) => (
            <span
              key={s.playerId}
              className="rounded-lg border border-orange-400/50 bg-orange-500/15 px-2.5 py-1 text-xs font-bold text-orange-200"
            >
              {s.name} ({s.askCount}x)
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
