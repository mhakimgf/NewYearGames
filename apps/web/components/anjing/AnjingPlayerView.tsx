'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  Flame,
  Lock,
  Play,
  Send,
  Shield,
  Swords,
  UserCheck,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type AnjingStateDTO,
  type PlayerPublic,
  type RoomStateDTO,
  type SuitChoice,
} from '@sipaling/shared';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { emitWithAck } from '@/lib/socket';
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
  playSecretReceived,
  playSecretSent,
  playSuitDraw,
  playSuitLock,
  playSuitPoint,
  playTap,
  playVoteConfirm,
  triggerHaptic,
} from '@/lib/sfx';

interface AnjingPlayerViewProps {
  state: RoomStateDTO;
  anjing: AnjingStateDTO;
  playerId: string;
  socket: Socket | null;
  secretQuestionOverride: { roundId: string; text: string } | null;
}

const SUIT_OPTIONS: Array<{ value: SuitChoice; label: string; emoji: string }> = [
  { value: 'BATU', label: 'BATU', emoji: '✊' },
  { value: 'GUNTING', label: 'GUNTING', emoji: '✌️' },
  { value: 'KERTAS', label: 'KERTAS', emoji: '🖐️' },
];

export function AnjingPlayerView({
  state,
  anjing,
  playerId,
  socket,
  secretQuestionOverride,
}: AnjingPlayerViewProps) {
  const round = anjing.activeRound;

  const [questionText, setQuestionText] = useState('');
  const [selectedAnswererId, setSelectedAnswererId] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [localSuitPick, setLocalSuitPick] = useState<{
    roundId: string;
    attempt: number;
    choice: SuitChoice;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastTransitionRef = useRef<string>('');
  const prevPendingCountRef = useRef<number>(0);
  const enteredRef = useRef<boolean>(false);
  const prevLocksRef = useRef<{ id: string; attempt: number; c: boolean; a: boolean }>({
    id: '',
    attempt: 0,
    c: false,
    a: false,
  });

  const attemptKey = round ? `${round.id}_${round.suitAttempt}` : '';
  useEffect(() => {
    setLocalSuitPick(null);
  }, [attemptKey]);

  useEffect(() => {
    setQuestionText('');
    setSelectedAnswererId(null);
    setSelectedTargetId(null);
    setPlayerSearch('');
    setError(null);
    prevPendingCountRef.current = 0;
  }, [round?.id]);

  useEffect(() => {
    if (!round) {
      if (!enteredRef.current) {
        enteredRef.current = true;
        playDangerStart();
      }
      return;
    }
    enteredRef.current = true;

    const transitionKey = `${round.id}_${round.status}_${round.suitAttempt}_${round.challengerSuitWins}_${round.answererSuitWins}_${round.lastSuitOutcome ?? ''}`;
    if (lastTransitionRef.current !== transitionKey) {
      lastTransitionRef.current = transitionKey;
      prevPendingCountRef.current = round.challenges.filter((c) => c.status === 'PENDING').length;

      if (round.status === 'WRITING_QUESTION') {
        if (round.roundNumber >= 2) playNextAskerPass();
        playAskerTurn();
        if (round.askerPlayerId === playerId) triggerHaptic([20, 20, 35]);
      } else if (round.status === 'WAITING_ANSWER') {
        if (round.answererPlayerId === playerId) {
          playSecretReceived();
          triggerHaptic([30, 30, 45]);
        } else {
          playSecretSent();
        }
      } else if (round.status === 'CHALLENGE_OPEN') {
        playDangerAlarm();
        triggerHaptic([25, 25, 45]);
      } else if (round.status === 'SUIT_DUEL') {
        if (round.suitAttempt === 1) {
          playDuelStart();
          triggerHaptic(30);
        } else if (round.lastSuitOutcome === 'DRAW') {
          playSuitDraw();
          triggerHaptic([35, 30, 35]);
        } else if (round.lastSuitOutcome === 'CHALLENGER_WON') {
          playSuitPoint(
            'CHALLENGER',
            round.challengerSuitWins >= round.suitTargetWins - 1
          );
          triggerHaptic([25, 20, 40]);
        } else if (round.lastSuitOutcome === 'ANSWERER_WON') {
          playSuitPoint(
            'ANSWERER',
            round.answererSuitWins >= round.suitTargetWins - 1
          );
          triggerHaptic([25, 20, 40]);
        }
      } else if (round.status === 'ENDED_SECRET') {
        playSecretKept();
        triggerHaptic(30);
      } else if (round.status === 'ENDED_REVEALED') {
        playQuestionExposed();
        triggerHaptic([50, 30, 90]);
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
  }, [round, playerId]);

  const askCountMap = useMemo(
    () => new Map(anjing.askerStats.map((s) => [s.playerId, s.askCount])),
    [anjing.askerStats]
  );
  const leastSet = useMemo(() => new Set(anjing.leastAskerIds), [anjing.leastAskerIds]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    const joined = state.players.filter((p) => p.isClaimed);
    const pool = joined.length > 0 ? joined : state.players;
    return pool
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }))
      .filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [state.players, playerSearch]);

  const runAction = async (event: string, payload?: unknown) => {
    if (!socket) return false;
    setBusy(true);
    setError(null);
    const res = await emitWithAck(socket, event, payload);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Aksi gagal');
      return false;
    }
    return true;
  };

  const handleSubmitSuit = async (
    roundId: string,
    submittedAttempt: number,
    choice: SuitChoice
  ) => {
    if (!socket) return;
    setBusy(true);
    setError(null);
    const res = await emitWithAck<RoomStateDTO>(socket, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId,
      choice,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal mengirim pilihan Suit');
      return;
    }
    playSuitLock();
    triggerHaptic(25);
    const nextRound = res.data?.anjing?.activeRound;
    if (
      nextRound &&
      nextRound.id === roundId &&
      nextRound.status === 'SUIT_DUEL' &&
      nextRound.suitAttempt === submittedAttempt
    ) {
      setLocalSuitPick({ roundId, attempt: submittedAttempt, choice });
    } else {
      setLocalSuitPick(null);
    }
  };

  if (!round) {
    return (
      <section className="danger-card overflow-hidden rounded-3xl">
        <div className="danger-stripe h-2 w-full" />
        <div className="p-7 text-center sm:p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500 animate-pulse" />
          <h1 className="mt-3 font-arcade text-base text-red-400">GAME ANJING</h1>
          <p className="mt-2 text-sm text-red-100/75">
            Mode berbahaya aktif. Menunggu host memulai ronde pertama...
          </p>
        </div>
      </section>
    );
  }

  const isAsker = playerId === round.askerPlayerId;
  const isAnswerer = playerId === round.answererPlayerId;
  const isChallenger = playerId === round.challengerPlayerId;

  const secretQuestion =
    round.secretQuestionText ??
    (secretQuestionOverride?.roundId === round.id ? secretQuestionOverride.text : null);

  const pendingChallenges = round.challenges.filter((c) => c.status === 'PENDING');
  const myPendingChallenge = pendingChallenges.some((c) => c.requesterPlayerId === playerId);
  const serverMyPicked =
    (isChallenger && round.challengerPicked) ||
    (isAnswerer && round.answererPicked) ||
    Boolean(round.mySuitChoice);
  const myLockedSuitChoice =
    round.mySuitChoice ??
    (localSuitPick &&
    localSuitPick.roundId === round.id &&
    localSuitPick.attempt === round.suitAttempt
      ? localSuitPick.choice
      : null);

  const leastAskerNames = anjing.askerStats
    .filter((s) => leastSet.has(s.playerId))
    .map((s) => s.name);

  return (
    <div className="space-y-3 sm:space-y-4">
      <ConfettiBurst
        trigger={round.status === 'ENDED_REVEALED' ? `anjing_${round.id}` : null}
        theme="danger"
      />

      <section className="danger-card overflow-hidden rounded-2xl sm:rounded-3xl">
        <div className="danger-stripe h-1.5 w-full" />
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/60 bg-danger-bg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-red-400 sm:px-3 sm:text-xs">
            <Flame className="h-3 w-3 text-orange-400" />
            Game Anjing | Ronde {round.roundNumber}
          </span>
          <span className="text-xs font-semibold text-orange-300">
            {round.askerName}
            {round.answererName ? ` -> ${round.answererName}` : ''}
          </span>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-400 bg-red-950/80 p-3 text-sm font-medium text-red-200">
          {error}
        </div>
      )}

      {/* PHASE 1: WRITING_QUESTION */}
      {round.status === 'WRITING_QUESTION' && isAsker && (
        <>
          <section className="danger-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400">
                <AlertTriangle className="h-3.5 w-3.5 text-orange-400" />
                Giliran Kamu Buat Pertanyaan Berbahaya!
              </div>
              <p className="mt-1 text-xs text-red-100/75">
                Tulis pertanyaan rahasia yang jawabannya mengarah ke 1 orang, lalu tunjuk penjawab.
              </p>
            </div>

            <textarea
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              rows={3}
              maxLength={240}
              placeholder="Contoh: Orang paling bau di sini..."
              className="w-full rounded-2xl border-2 border-red-500/50 bg-danger-bg p-3 text-base text-white placeholder:text-red-200/35 focus:border-red-400 focus:outline-none"
            />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-bold uppercase tracking-wider text-orange-300">
                  Pilih Target Penjawab (Pemain B)
                </span>
                <span className="text-red-200/65">Min bertanya: {anjing.minAskCount}x</span>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nama penjawab..."
                  className="w-full rounded-xl border border-red-500/40 bg-danger-bg py-2.5 pl-3.5 pr-9 text-base text-white placeholder:text-red-200/35 focus:border-red-400 focus:outline-none"
                />
                {playerSearch && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-red-200/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {filteredPlayers
                  .filter((p) => p.id !== playerId)
                  .map((p: PlayerPublic) => {
                    const isLeast = leastSet.has(p.id);
                    const count = askCountMap.get(p.id) ?? 0;
                    const selected = selectedAnswererId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          playTap();
                          triggerHaptic(12);
                          setSelectedAnswererId(p.id);
                        }}
                        className={`pixel-btn relative flex min-h-[54px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center ${
                          selected
                            ? 'border-red-400 bg-red-600/35 text-white shadow-danger-red'
                            : isLeast
                            ? 'border-orange-400/60 bg-orange-500/15 text-orange-100 hover:border-red-400'
                            : 'border-red-500/35 bg-danger-bg/90 text-white hover:border-red-400'
                        }`}
                      >
                        {selected && (
                          <span className="absolute right-1 top-1 rounded-full bg-red-500 p-0.5 text-white">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        <span className="w-full truncate text-sm font-bold">{p.name}</span>
                        <span className="mt-0.5 text-[10px] text-red-200/75">
                          {isLeast ? `Sedikit (${count}x)` : `${count}x`}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </section>

          <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-red-500/40 bg-danger-bg/95 px-3 pt-2.5 backdrop-blur">
            <div className="mx-auto max-w-2xl">
              <button
                type="button"
                disabled={busy || questionText.trim().length < 3 || !selectedAnswererId}
                onClick={async () => {
                  const ok = await runAction(SOCKET_EVENTS.ANJING_SUBMIT_QUESTION, {
                    roundId: round.id,
                    questionText,
                    answererPlayerId: selectedAnswererId,
                  });
                  if (ok) playVoteConfirm();
                }}
                className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                KIRIM PERTANYAAN RAHASIA
              </button>
            </div>
          </div>
        </>
      )}

      {round.status === 'WRITING_QUESTION' && !isAsker && (
        <section className="danger-card rounded-3xl p-7 text-center">
          <Lock className="mx-auto h-10 w-10 text-red-500 animate-pulse" />
          <h2 className="mt-3 font-arcade text-sm text-red-400">
            {round.askerName.toUpperCase()} SEDANG MERACIK SOAL...
          </h2>
          <p className="mt-2 text-sm text-red-100/75">
            Hati-hati! {round.askerName} sedang menulis pertanyaan rahasia dan memilih targetnya!
          </p>
        </section>
      )}

      {/* PHASE 2: WAITING_ANSWER */}
      {round.status === 'WAITING_ANSWER' && isAnswerer && (
        <>
          <section className="danger-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div className="overflow-hidden rounded-2xl border-2 border-red-500 bg-danger-bg/95 shadow-danger-red">
              <div className="danger-stripe h-1.5 w-full" />
              <div className="p-3.5 sm:p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-400">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Pertanyaan Rahasia Dari {round.askerName}
                </div>
                <div className="mt-1.5 text-lg font-extrabold leading-snug text-white sm:text-xl">
                  {secretQuestion ?? 'Memuat pertanyaan...'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-orange-300">
                Pilih 1 Orang Sebagai Jawabanmu
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nama jawaban..."
                  className="w-full rounded-xl border border-red-500/40 bg-danger-bg py-2.5 pl-3.5 pr-9 text-base text-white placeholder:text-red-200/35 focus:border-red-400 focus:outline-none"
                />
                {playerSearch && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-red-200/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {filteredPlayers.map((p) => {
                  const selected = selectedTargetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        triggerHaptic(12);
                        setSelectedTargetId(p.id);
                      }}
                      className={`pixel-btn relative flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center ${
                        selected
                          ? 'border-red-400 bg-red-600/35 text-white shadow-danger-red'
                          : 'border-red-500/35 bg-danger-bg/90 text-white hover:border-red-400'
                      }`}
                    >
                      {selected && (
                        <span className="absolute right-1 top-1 rounded-full bg-red-500 p-0.5 text-white">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                      <span className="w-full truncate text-sm font-bold">{p.name}</span>
                      {p.id === playerId && (
                        <span className="text-[10px] text-orange-300">(Kamu)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-red-500/40 bg-danger-bg/95 px-3 pt-2.5 backdrop-blur">
            <div className="mx-auto max-w-2xl">
              <button
                type="button"
                disabled={busy || !selectedTargetId}
                onClick={async () => {
                  const ok = await runAction(SOCKET_EVENTS.ANJING_SUBMIT_ANSWER, {
                    roundId: round.id,
                    targetPlayerId: selectedTargetId,
                  });
                  if (ok) playVoteConfirm();
                }}
                className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                KIRIM JAWABAN KE PUBLIK
              </button>
            </div>
          </div>
        </>
      )}

      {round.status === 'WAITING_ANSWER' && !isAnswerer && (
        <section className="danger-card space-y-3 rounded-3xl p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-orange-400 animate-pulse" />
          <h2 className="font-arcade text-sm text-red-400">
            {round.answererName?.toUpperCase()} SEDANG MENJAWAB
          </h2>
          {isAsker && secretQuestion ? (
            <div className="rounded-xl border border-red-500/40 bg-danger-bg/90 p-3 text-sm text-red-100">
              Pertanyaan rahasiamu:{' '}
              <span className="font-bold text-orange-300">{secretQuestion}</span>
            </div>
          ) : (
            <p className="text-sm text-red-100/75">
              Pertanyaan rahasia sudah masuk ke {round.answererName}. Siap-siap dengar namanya!
            </p>
          )}
        </section>
      )}

      {/* PHASE 3: CHALLENGE_OPEN */}
      {round.status === 'CHALLENGE_OPEN' && (
        <>
          <section className="danger-card overflow-hidden rounded-3xl text-center">
            <div className="danger-stripe h-2 w-full" />
            <div className="space-y-4 p-5">
              <div className="text-xs font-bold uppercase tracking-widest text-orange-300">
                Jawaban {round.answererName} Adalah...
              </div>
              <div className="animate-arcade-pop animate-danger-glow animate-shake rounded-2xl border-2 border-red-500 bg-danger-bg px-3 py-4 font-arcade text-2xl text-red-400">
                {round.answerTargetPlayerName}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-danger-bg px-3 py-1 text-xs text-red-200/85">
                <Lock className="h-3.5 w-3.5 text-red-400" />
                Pertanyaan masih RAHASIA! Duel Suit menentukan nasibnya!
              </div>

              {isAsker && (
                <div className="space-y-3 border-t border-red-500/30 pt-4 text-left">
                  <div className="text-xs font-bold uppercase tracking-wider text-red-400">
                    Pilih Lawan Suit Untuk {round.answererName}
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(SOCKET_EVENTS.ANJING_DECIDE_CHALLENGER, {
                        roundId: round.id,
                        challengerPlayerId: null,
                      })
                    }
                    className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500"
                  >
                    <Swords className="h-4 w-4" />
                    SUIT LANGSUNG (SAYA VS {round.answererName?.toUpperCase()})
                  </button>

                  {pendingChallenges.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-xs text-red-200/75">Pemain lain yang menantang B:</div>
                      {pendingChallenges.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(SOCKET_EVENTS.ANJING_DECIDE_CHALLENGER, {
                              roundId: round.id,
                              challengerPlayerId: c.requesterPlayerId,
                            })
                          }
                          className="pixel-btn flex w-full items-center justify-between rounded-xl border border-orange-400 bg-orange-500/20 px-4 py-3 text-sm font-bold text-orange-200 hover:bg-orange-500 hover:text-danger-bg"
                        >
                          <span>Setujui Tantangan {c.requesterName}</span>
                          <UserCheck className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-red-200/60">
                      Belum ada penantang lain. Kamu bisa langsung Suit atau tunggu sebentar.
                    </p>
                  )}
                </div>
              )}

              {isAnswerer && (
                <div className="rounded-xl border border-red-500/40 bg-danger-bg/90 p-4 text-sm text-red-100/85">
                  Bersiap Suit! Menunggu {round.askerName} menentukan siapa lawanmu.
                </div>
              )}

              {!isAsker && !isAnswerer && myPendingChallenge && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-orange-400/60 bg-orange-500/15 px-4 py-3 text-sm font-bold text-orange-200">
                  <CheckCircle2 className="h-4 w-4" />
                  Tantangan terkirim! Menunggu persetujuan {round.askerName}...
                </div>
              )}
            </div>
          </section>

          {!isAsker && !isAnswerer && !myPendingChallenge && (
            <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-red-500/40 bg-danger-bg/95 px-3 pt-2.5 backdrop-blur">
              <div className="mx-auto max-w-2xl">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runAction(SOCKET_EVENTS.ANJING_REQUEST_CHALLENGE, {
                      roundId: round.id,
                    });
                    if (ok) playVoteConfirm();
                  }}
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500"
                >
                  <Flame className="h-5 w-5 text-orange-300" />
                  TANTANG {round.answererName?.toUpperCase()} SUIT!
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* PHASE 4: SUIT_DUEL */}
      {round.status === 'SUIT_DUEL' && (() => {
        const isMatchPoint =
          Math.max(round.challengerSuitWins, round.answererSuitWins) >=
          round.suitTargetWins - 1;
        return (
        <section className="danger-card overflow-hidden rounded-3xl text-center">
          <div className="danger-stripe h-2 w-full" />
          <div className="space-y-4 p-4 sm:p-5">
            <div
              className={`inline-block rounded-full border px-3 py-1 text-xs font-extrabold uppercase tracking-widest ${
                isMatchPoint
                  ? 'border-red-400 bg-red-600/35 text-orange-200 animate-pulse'
                  : 'border-red-500/60 bg-red-600/20 text-orange-300'
              }`}
            >
              {isMatchPoint
                ? `MATCH POINT! MENANG ${round.suitTargetWins} DULUAN | SUIT #${round.suitAttempt}`
                : `Menang ${round.suitTargetWins} Duluan | Suit #${round.suitAttempt}`}
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border border-red-500/40 bg-danger-bg/90 p-3">
              <div className="flex min-w-0 items-center gap-2 text-left">
                <PlayerAvatar
                  name={round.challengerName ?? 'P'}
                  avatarUrl={state.players.find((p) => p.id === round.challengerPlayerId)?.avatarUrl}
                  size="sm"
                  className="border-red-400"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-red-300">
                    {round.challengerName}
                  </div>
                  <div className="mt-1 flex items-center gap-1">
                    {Array.from({ length: round.suitTargetWins }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full border ${
                          idx < round.challengerSuitWins
                            ? 'border-red-300 bg-red-500'
                            : 'border-red-500/40 bg-danger-surface'
                        }`}
                      />
                    ))}
                    <span className="ml-1 font-arcade text-xs text-white">
                      {round.challengerSuitWins}
                    </span>
                  </div>
                </div>
              </div>
              <div className="animate-heartbeat font-arcade text-sm text-red-400">
                {round.challengerSuitWins} - {round.answererSuitWins}
              </div>
              <div className="flex min-w-0 items-center justify-end gap-2 text-right">
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-orange-300">
                    {round.answererName}
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-1">
                    <span className="mr-1 font-arcade text-xs text-white">
                      {round.answererSuitWins}
                    </span>
                    {Array.from({ length: round.suitTargetWins }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full border ${
                          idx < round.answererSuitWins
                            ? 'border-emerald-300 bg-emerald-400'
                            : 'border-orange-400/40 bg-danger-surface'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <PlayerAvatar
                  name={round.answererName ?? 'P'}
                  avatarUrl={state.players.find((p) => p.id === round.answererPlayerId)?.avatarUrl}
                  size="sm"
                  className="border-orange-400"
                />
              </div>
            </div>

            <div className="text-sm text-red-100/80">
              Jawaban B:{' '}
              <span className="font-bold text-orange-300">{round.answerTargetPlayerName}</span>
            </div>

            {round.suitAttempt >= 2 && round.lastSuitOutcome === 'DRAW' && (
              <div className="animate-shake rounded-xl border border-orange-400/70 bg-orange-500/20 p-3 text-xs font-bold text-orange-200">
                SERI! ({round.lastChallengerChoice} vs {round.lastAnswererChoice}) - Pilih ulang!
              </div>
            )}
            {round.suitAttempt >= 2 && round.lastSuitOutcome === 'CHALLENGER_WON' && (
              <div className="animate-arcade-pop rounded-xl border border-red-400/80 bg-red-600/25 p-3 text-xs font-bold text-red-200">
                POIN UNTUK {round.challengerName?.toUpperCase()}! ({round.lastChallengerChoice} kalahkan {round.lastAnswererChoice})
              </div>
            )}
            {round.suitAttempt >= 2 && round.lastSuitOutcome === 'ANSWERER_WON' && (
              <div className="animate-arcade-pop rounded-xl border border-emerald-400/80 bg-emerald-500/20 p-3 text-xs font-bold text-emerald-200">
                POIN UNTUK {round.answererName?.toUpperCase()}! ({round.lastAnswererChoice} kalahkan {round.lastChallengerChoice})
              </div>
            )}

            {isChallenger || isAnswerer ? (
              serverMyPicked ? (
                <div className="rounded-2xl border border-red-400/60 bg-danger-bg/90 p-5">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-orange-400" />
                  <div className="mt-2 font-arcade text-sm text-orange-300">
                    PILIHAN TERKUNCI{myLockedSuitChoice ? `: ${myLockedSuitChoice}` : ''}
                  </div>
                  <p className="mt-1 text-xs text-red-100/75">Menunggu lawan mengunci pilihan...</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  {SUIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitSuit(round.id, round.suitAttempt, opt.value)}
                      className="pixel-btn flex min-h-[108px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-red-500/75 bg-danger-bg py-4 text-white shadow-danger-red hover:border-red-300 hover:bg-red-600"
                    >
                      <span className="text-4xl">{opt.emoji}</span>
                      <span className="text-xs font-extrabold tracking-wide">{opt.label}</span>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="rounded-xl border border-red-500/40 bg-danger-bg/90 p-4 text-sm text-red-100/85">
                {round.challengerName}: {round.challengerPicked ? 'Sudah Pilih' : 'Memilih...'} |{' '}
                {round.answererName}: {round.answererPicked ? 'Sudah Pilih' : 'Memilih...'}
              </div>
            )}
          </div>
        </section>
        );
      })()}

      {/* PHASE 5: ENDED_SECRET / ENDED_REVEALED */}
      {(round.status === 'ENDED_SECRET' || round.status === 'ENDED_REVEALED') && (
        <>
          <section className="danger-card animate-arcade-pop overflow-hidden rounded-3xl text-center">
            {round.status === 'ENDED_REVEALED' && <div className="danger-stripe h-2 w-full" />}
            <div className="space-y-4 p-5 sm:p-6">
              <div className="text-xs font-bold uppercase tracking-wider text-red-200/85">
                Skor Akhir Suit: {round.challengerName} {round.challengerSuitWins} -{' '}
                {round.answererSuitWins} {round.answererName} ({round.lastChallengerChoice} vs{' '}
                {round.lastAnswererChoice})
              </div>

              {round.status === 'ENDED_SECRET' ? (
                <>
                  <Shield className="mx-auto h-12 w-12 text-emerald-400" />
                  <div className="font-arcade text-base text-emerald-300 sm:text-lg">
                    {round.answererName?.toUpperCase()} SELAMAT!
                  </div>
                  <p className="text-sm text-red-100/85">
                    Pertanyaan tetap <span className="font-bold text-orange-300">RAHASIA</span> dan
                    tidak disebar! Publik hanya tahu jawaban B:{' '}
                    <span className="font-bold text-white">{round.answerTargetPlayerName}</span>.
                  </p>
                </>
              ) : (
                <>
                  <Eye className="mx-auto h-12 w-12 text-red-400" />
                  <div className="font-arcade text-base text-red-400 sm:text-lg">
                    TERBONGKAR! {round.challengerName?.toUpperCase()} MENANG!
                  </div>
                  <div className="animate-shake animate-danger-glow rounded-2xl border-2 border-red-500 bg-danger-bg p-4">
                    <div className="text-xs font-bold uppercase text-orange-300">
                      Pertanyaan Aslinya:
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-white sm:text-xl">
                      &ldquo;{round.revealedQuestionText}&rdquo;
                    </div>
                    <div className="mt-2 text-sm font-semibold text-red-300">
                      Jawaban {round.answererName}: {round.answerTargetPlayerName}
                    </div>
                  </div>
                </>
              )}

              <div className="rounded-xl border border-red-500/35 bg-danger-bg/90 p-3 text-xs text-red-100/80">
                <div>
                  Ronde berikutnya:{' '}
                  <span className="font-bold text-orange-300">{anjing.nextAskerName}</span> akan
                  menjadi Pembuat Pertanyaan!
                </div>
                <div className="mt-1 text-red-200/60">
                  Paling sedikit buat pertanyaan ({anjing.minAskCount}x):{' '}
                  {leastAskerNames.slice(0, 6).join(', ')}
                  {leastAskerNames.length > 6 ? ` (+${leastAskerNames.length - 6} lainnya)` : ''}
                </div>
              </div>
            </div>
          </section>

          {anjing.nextAskerPlayerId === playerId && (
            <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-red-500/40 bg-danger-bg/95 px-3 pt-2.5 backdrop-blur">
              <div className="mx-auto max-w-2xl">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction(SOCKET_EVENTS.ANJING_NEXT_ROUND, {})}
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500"
                >
                  <Play className="h-4 w-4" />
                  MULAI GILIRAN SAYA SEKARANG
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
