'use client';

import { useEffect, useMemo, useState } from 'react';
import {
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
import { emitWithAck } from '@/lib/socket';
import { playSuitDraw, playSuitWin, playVoteConfirm, playVotingClosed } from '@/lib/sfx';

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
  const [localSuitChoice, setLocalSuitChoice] = useState<SuitChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attemptKey = round ? `${round.id}_${round.suitAttempt}` : '';
  useEffect(() => {
    setLocalSuitChoice(null);
  }, [attemptKey]);

  useEffect(() => {
    setQuestionText('');
    setSelectedAnswererId(null);
    setSelectedTargetId(null);
    setPlayerSearch('');
    setError(null);
  }, [round?.id]);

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

  const askCountMap = useMemo(
    () => new Map(anjing.askerStats.map((s) => [s.playerId, s.askCount])),
    [anjing.askerStats]
  );
  const leastSet = useMemo(() => new Set(anjing.leastAskerIds), [anjing.leastAskerIds]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return state.players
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

  if (!round) {
    return (
      <section className="pixel-card rounded-3xl p-7 text-center sm:p-8">
        <Swords className="mx-auto h-10 w-10 text-arcade-blue animate-pulse" />
        <h1 className="mt-3 font-arcade text-base text-arcade-yellow">GAME ANJING</h1>
        <p className="mt-2 text-sm text-white/75">
          Menunggu host memulai ronde pertama...
        </p>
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
  const myCurrentSuit = round.mySuitChoice ?? localSuitChoice;

  const leastAskerNames = anjing.askerStats
    .filter((s) => leastSet.has(s.playerId))
    .map((s) => s.name);

  return (
    <div className="space-y-3 sm:space-y-4">
      <ConfettiBurst trigger={round.status === 'ENDED_REVEALED' ? `anjing_${round.id}` : null} />

      <section className="pixel-card rounded-2xl px-4 py-3 sm:rounded-3xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-arcade-blue/50 bg-arcade-bg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-arcade-blue sm:px-3 sm:text-xs">
            Game Anjing | Ronde {round.roundNumber}
          </span>
          <span className="text-xs font-semibold text-arcade-yellow">
            {round.askerName}
            {round.answererName ? ` -> ${round.answererName}` : ''}
          </span>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-400/60 bg-rose-500/15 p-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* PHASE 1: WRITING_QUESTION */}
      {round.status === 'WRITING_QUESTION' && isAsker && (
        <>
          <section className="pixel-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-arcade-yellow">
                Giliran Kamu Membuat Pertanyaan!
              </div>
              <p className="mt-1 text-xs text-white/75">
                Tulis pertanyaan rahasia yang jawabannya mengarah ke 1 orang, lalu pilih penjawab.
              </p>
            </div>

            <textarea
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              rows={3}
              maxLength={240}
              placeholder="Contoh: Orang paling bau di sini..."
              className="w-full rounded-2xl border-2 border-arcade-purple/50 bg-arcade-bg p-3 text-base text-white placeholder:text-white/40 focus:border-arcade-yellow focus:outline-none"
            />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-bold uppercase tracking-wider text-arcade-blue">
                  Pilih Penjawab (Pemain B)
                </span>
                <span className="text-white/60">Min bertanya: {anjing.minAskCount}x</span>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nama penjawab..."
                  className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg py-2.5 pl-3.5 pr-9 text-base text-white placeholder:text-white/40 focus:border-arcade-blue focus:outline-none"
                />
                {playerSearch && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60"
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
                        onClick={() => setSelectedAnswererId(p.id)}
                        className={`pixel-btn relative flex min-h-[54px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center ${
                          selected
                            ? 'border-arcade-yellow bg-arcade-yellow/25 text-arcade-yellow shadow-neon-yellow'
                            : isLeast
                            ? 'border-emerald-400/50 bg-emerald-500/10 text-white hover:border-arcade-blue'
                            : 'border-arcade-purple/40 bg-arcade-bg/85 text-white hover:border-arcade-blue'
                        }`}
                      >
                        {selected && (
                          <span className="absolute right-1 top-1 rounded-full bg-arcade-yellow p-0.5 text-arcade-bg">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        <span className="w-full truncate text-sm font-bold">{p.name}</span>
                        <span className="mt-0.5 text-[10px] text-white/70">
                          {isLeast ? `Sedikit (${count}x)` : `${count}x`}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </section>

          <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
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
                className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                KIRIM PERTANYAAN RAHASIA
              </button>
            </div>
          </div>
        </>
      )}

      {round.status === 'WRITING_QUESTION' && !isAsker && (
        <section className="pixel-card rounded-3xl p-7 text-center">
          <Lock className="mx-auto h-10 w-10 text-arcade-purple animate-pulse" />
          <h2 className="mt-3 font-arcade text-sm text-arcade-yellow">
            {round.askerName.toUpperCase()} SEDANG MENULIS...
          </h2>
          <p className="mt-2 text-sm text-white/75">
            Tunggu {round.askerName} membuat pertanyaan rahasia dan menunjuk penjawab!
          </p>
        </section>
      )}

      {/* PHASE 2: WAITING_ANSWER */}
      {round.status === 'WAITING_ANSWER' && isAnswerer && (
        <>
          <section className="pixel-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div className="rounded-2xl border-2 border-arcade-yellow bg-arcade-bg/90 p-3.5 shadow-neon-yellow sm:p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-arcade-yellow">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                Pertanyaan Rahasia Dari {round.askerName}
              </div>
              <div className="mt-1.5 text-lg font-extrabold leading-snug text-white sm:text-xl">
                {secretQuestion ?? 'Memuat pertanyaan...'}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-arcade-blue">
                Pilih 1 Orang Sebagai Jawabanmu
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nama jawaban..."
                  className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg py-2.5 pl-3.5 pr-9 text-base text-white placeholder:text-white/40 focus:border-arcade-blue focus:outline-none"
                />
                {playerSearch && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60"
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
                      onClick={() => setSelectedTargetId(p.id)}
                      className={`pixel-btn relative flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center ${
                        selected
                          ? 'border-arcade-yellow bg-arcade-yellow/25 text-arcade-yellow shadow-neon-yellow'
                          : 'border-arcade-purple/40 bg-arcade-bg/85 text-white hover:border-arcade-blue'
                      }`}
                    >
                      {selected && (
                        <span className="absolute right-1 top-1 rounded-full bg-arcade-yellow p-0.5 text-arcade-bg">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                      <span className="w-full truncate text-sm font-bold">{p.name}</span>
                      {p.id === playerId && (
                        <span className="text-[10px] text-arcade-blue">(Kamu)</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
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
                className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                KIRIM JAWABAN KE PUBLIK
              </button>
            </div>
          </div>
        </>
      )}

      {round.status === 'WAITING_ANSWER' && !isAnswerer && (
        <section className="pixel-card space-y-3 rounded-3xl p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-arcade-blue animate-pulse" />
          <h2 className="font-arcade text-sm text-arcade-yellow">
            {round.answererName?.toUpperCase()} SEDANG MENJAWAB
          </h2>
          {isAsker && secretQuestion ? (
            <div className="rounded-xl border border-arcade-purple/40 bg-arcade-bg/80 p-3 text-sm text-white/85">
              Pertanyaan rahasiamu: <span className="font-bold text-arcade-yellow">{secretQuestion}</span>
            </div>
          ) : (
            <p className="text-sm text-white/75">
              Pertanyaan rahasia sudah dikirim ke {round.answererName}. Tunggu jawabannya muncul!
            </p>
          )}
        </section>
      )}

      {/* PHASE 3: CHALLENGE_OPEN */}
      {round.status === 'CHALLENGE_OPEN' && (
        <>
          <section className="pixel-card space-y-4 rounded-3xl p-5 text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-arcade-blue">
              Jawaban {round.answererName} Adalah...
            </div>
            <div className="animate-arcade-pop rounded-2xl border-2 border-arcade-yellow bg-arcade-bg/90 px-3 py-4 font-arcade text-2xl text-arcade-yellow shadow-neon-yellow">
              {round.answerTargetPlayerName}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-arcade-bg px-3 py-1 text-xs text-white/75">
              <Lock className="h-3.5 w-3.5 text-arcade-purple" />
              Pertanyaan masih RAHASIA! Ayo tentukan duel Suit!
            </div>

            {isAsker && (
              <div className="space-y-3 border-t border-arcade-purple/30 pt-4 text-left">
                <div className="text-xs font-bold uppercase tracking-wider text-arcade-yellow">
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
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg"
                >
                  <Swords className="h-4 w-4" />
                  SUIT LANGSUNG (SAYA VS {round.answererName?.toUpperCase()})
                </button>

                {pendingChallenges.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-xs text-white/70">Pemain lain yang menantang B:</div>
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
                        className="pixel-btn flex w-full items-center justify-between rounded-xl border border-arcade-blue bg-arcade-blue/20 px-4 py-3 text-sm font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg"
                      >
                        <span>Setujui Tantangan {c.requesterName}</span>
                        <UserCheck className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/60">
                    Belum ada pemain lain yang menantang. Kamu bisa langsung Suit atau tunggu sebentar.
                  </p>
                )}
              </div>
            )}

            {isAnswerer && (
              <div className="rounded-xl border border-arcade-purple/40 bg-arcade-bg/80 p-4 text-sm text-white/80">
                Bersiap Suit! Menunggu {round.askerName} menentukan lawan Suit.
              </div>
            )}

            {!isAsker && !isAnswerer && myPendingChallenge && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Tantangan terkirim! Menunggu persetujuan {round.askerName}...
              </div>
            )}
          </section>

          {!isAsker && !isAnswerer && !myPendingChallenge && (
            <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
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
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-blue bg-arcade-blue py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-blue"
                >
                  <Flame className="h-5 w-5" />
                  TANTANG {round.answererName?.toUpperCase()} SUIT!
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* PHASE 4: SUIT_DUEL */}
      {round.status === 'SUIT_DUEL' && (
        <section className="pixel-card space-y-4 rounded-3xl p-4 text-center sm:p-5">
          <div className="text-xs font-bold uppercase tracking-widest text-arcade-blue">
            Duel Suit (Percobaan #{round.suitAttempt})
          </div>
          <div className="font-arcade text-sm text-arcade-yellow sm:text-lg">
            {round.challengerName} VS {round.answererName}
          </div>
          <div className="text-sm text-white/80">
            Jawaban B:{' '}
            <span className="font-bold text-arcade-yellow">{round.answerTargetPlayerName}</span>
          </div>

          {round.lastSuitOutcome === 'DRAW' && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-500/15 p-3 text-xs font-bold text-amber-200">
              SERI! ({round.lastChallengerChoice} vs {round.lastAnswererChoice}) - Pilih ulang!
            </div>
          )}

          {isChallenger || isAnswerer ? (
            myCurrentSuit ? (
              <div className="rounded-2xl border border-emerald-400/60 bg-emerald-500/15 p-5">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                <div className="mt-2 font-arcade text-sm text-emerald-300">
                  PILIHAN TERKUNCI: {myCurrentSuit}
                </div>
                <p className="mt-1 text-xs text-white/75">Menunggu lawan mengunci pilihan...</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 pt-2">
                {SUIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const ok = await runAction(SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
                        roundId: round.id,
                        choice: opt.value,
                      });
                      if (ok) {
                        setLocalSuitChoice(opt.value);
                        playVoteConfirm();
                      }
                    }}
                    className="pixel-btn flex min-h-[108px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-bg py-4 text-white hover:bg-arcade-yellow hover:text-arcade-bg"
                  >
                    <span className="text-4xl">{opt.emoji}</span>
                    <span className="text-xs font-extrabold tracking-wide">{opt.label}</span>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="rounded-xl border border-arcade-purple/40 bg-arcade-bg/80 p-4 text-sm text-white/80">
              {round.challengerName}: {round.challengerPicked ? 'Sudah Pilih' : 'Memilih...'} |{' '}
              {round.answererName}: {round.answererPicked ? 'Sudah Pilih' : 'Memilih...'}
            </div>
          )}
        </section>
      )}

      {/* PHASE 5: ENDED_SECRET / ENDED_REVEALED */}
      {(round.status === 'ENDED_SECRET' || round.status === 'ENDED_REVEALED') && (
        <>
          <section className="pixel-card animate-arcade-pop space-y-4 rounded-3xl p-5 text-center sm:p-6">
            <div className="text-xs font-bold uppercase tracking-wider text-white/70">
              Hasil Suit: {round.challengerName} ({round.lastChallengerChoice}) vs{' '}
              {round.answererName} ({round.lastAnswererChoice})
            </div>

            {round.status === 'ENDED_SECRET' ? (
              <>
                <Shield className="mx-auto h-12 w-12 text-emerald-400" />
                <div className="font-arcade text-base text-emerald-300 sm:text-lg">
                  {round.answererName?.toUpperCase()} MENANG!
                </div>
                <p className="text-sm text-white/80">
                  Pertanyaan tetap <span className="font-bold text-arcade-yellow">RAHASIA</span> dan
                  tidak disebar! Yang diketahui semua orang hanyalah jawaban B:{' '}
                  <span className="font-bold text-arcade-blue">{round.answerTargetPlayerName}</span>.
                </p>
              </>
            ) : (
              <>
                <Eye className="mx-auto h-12 w-12 text-arcade-yellow" />
                <div className="font-arcade text-base text-arcade-yellow sm:text-lg">
                  {round.challengerName?.toUpperCase()} MENANG! PERTANYAAN DISEBAR!
                </div>
                <div className="rounded-2xl border-2 border-arcade-yellow bg-arcade-bg/90 p-4 shadow-neon-yellow">
                  <div className="text-xs font-bold uppercase text-arcade-blue">Pertanyaannya:</div>
                  <div className="mt-1 text-lg font-extrabold text-white sm:text-xl">
                    &ldquo;{round.revealedQuestionText}&rdquo;
                  </div>
                  <div className="mt-2 text-sm text-arcade-yellow">
                    Jawaban {round.answererName}: {round.answerTargetPlayerName}
                  </div>
                </div>
              </>
            )}

            <div className="rounded-xl border border-arcade-purple/40 bg-arcade-bg/75 p-3 text-xs text-white/80">
              <div>
                Ronde berikutnya:{' '}
                <span className="font-bold text-arcade-yellow">{anjing.nextAskerName}</span> akan
                menjadi Pembuat Pertanyaan!
              </div>
              <div className="mt-1 text-white/60">
                Paling sedikit buat pertanyaan ({anjing.minAskCount}x):{' '}
                {leastAskerNames.slice(0, 6).join(', ')}
                {leastAskerNames.length > 6 ? ` (+${leastAskerNames.length - 6} lainnya)` : ''}
              </div>
            </div>
          </section>

          {anjing.nextAskerPlayerId === playerId && (
            <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
              <div className="mx-auto max-w-2xl">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction(SOCKET_EVENTS.ANJING_NEXT_ROUND, {})}
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow"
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
