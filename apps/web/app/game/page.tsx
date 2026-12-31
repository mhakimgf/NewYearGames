'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, Send, Trophy, Users } from 'lucide-react';
import { CATEGORY_LABEL_MAP } from '@sipaling/config';
import {
  SOCKET_EVENTS,
  type PlayerPublic,
  type RoomStateDTO,
  type VotingProgressDTO,
} from '@sipaling/shared';
import { AmbientBackdrop } from '@/components/AmbientBackdrop';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { BgmControl } from '@/components/BgmControl';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { CountdownTimer } from '@/components/CountdownTimer';
import { ParticipantGrid } from '@/components/ParticipantGrid';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { SoundToggle } from '@/components/SoundToggle';
import { VotingLeaderboard } from '@/components/VotingLeaderboard';
import { AnjingPlayerView } from '@/components/anjing/AnjingPlayerView';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import {
  playAwardsFanfare,
  playDrumroll,
  playRevealFanfare,
  playRoundStart,
  playVoteConfirm,
  playVotingClosed,
  triggerHaptic,
} from '@/lib/sfx';
import { getLastRoomCode, loadPlayerSession } from '@/lib/storage';

function GamePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get('code') ?? getLastRoomCode() ?? '').toUpperCase();

  const socketRef = useRef<ReturnType<typeof createArcadeSocket> | null>(null);
  const activeRoundIdRef = useRef<string | null>(null);
  const lastSoundKeyRef = useRef<string>('');

  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [connected, setConnected] = useState(false);
  const [playerName, setPlayerName] = useState<string>('');
  const [playerId, setPlayerId] = useState<string>('');
  const [selectedTarget, setSelectedTarget] = useState<PlayerPublic | null>(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secretQuestionOverride, setSecretQuestionOverride] = useState<{
    roundId: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!roomCode) {
      router.replace('/join');
      return;
    }

    const session = loadPlayerSession(roomCode);
    if (!session) {
      router.replace(`/join?code=${encodeURIComponent(roomCode)}`);
      return;
    }

    setPlayerName(session.playerName);
    setPlayerId(session.playerId);

    const socket = createArcadeSocket();
    socketRef.current = socket;

    const applyState = (nextState: RoomStateDTO, preserveVoteFlag = true) => {
      const nextRoundId = nextState.activeRound?.id ?? null;
      if (nextRoundId !== activeRoundIdRef.current) {
        activeRoundIdRef.current = nextRoundId;
        setSelectedTarget(null);
        setHasVoted(Boolean(nextState.myHasVoted));
      } else if (!preserveVoteFlag || typeof nextState.myHasVoted === 'boolean') {
        setHasVoted(Boolean(nextState.myHasVoted));
      }
      setState(nextState);

      if (nextState.status === 'LOBBY') {
        router.replace(`/lobby?code=${encodeURIComponent(roomCode)}`);
      }
    };

    const joinAsPlayer = async () => {
      const res = await emitWithAck<{
        playerId: string;
        playerName: string;
        state: RoomStateDTO;
      }>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode,
        playerId: session.playerId,
        playerToken: session.playerToken,
      });

      if (!res.ok || !res.data) {
        setError(res.error ?? 'Sesi pemain tidak valid, silakan join ulang.');
        return;
      }
      setError(null);
      applyState(res.data.state, false);
    };

    socket.on('connect', () => {
      setConnected(true);
      void joinAsPlayer();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on(SOCKET_EVENTS.ROOM_STATE, (nextState: RoomStateDTO) => {
      applyState(nextState, true);
    });

    socket.on(SOCKET_EVENTS.GAME_ROUND_START, (nextState: RoomStateDTO) => {
      activeRoundIdRef.current = nextState.activeRound?.id ?? null;
      setSelectedTarget(null);
      setHasVoted(false);
      setError(null);
      setState(nextState);
    });

    socket.on(
      SOCKET_EVENTS.ANJING_SECRET_QUESTION,
      (payload: { roundId: string; secretQuestionText: string }) => {
        setSecretQuestionOverride({
          roundId: payload.roundId,
          text: payload.secretQuestionText,
        });
      }
    );

    socket.on(SOCKET_EVENTS.VOTE_PROGRESS, (progress: VotingProgressDTO) => {
      setState((prev) => {
        if (!prev?.activeRound || prev.activeRound.id !== progress.roundId) return prev;
        return {
          ...prev,
          connectedCount: progress.connectedCount,
          activeRound: {
            ...prev.activeRound,
            votedCount: progress.votedCount,
            connectedCount: progress.connectedCount,
            totalPlayers: progress.totalPlayers,
          },
        };
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomCode, router]);

  const handleSubmitVote = async () => {
    const socket = socketRef.current;
    const round = state?.activeRound;
    if (!socket || !round || !selectedTarget || hasVoted) return;

    setSubmitting(true);
    setError(null);

    const res = await emitWithAck<VotingProgressDTO>(socket, SOCKET_EVENTS.VOTE_SUBMIT, {
      roundId: round.id,
      targetPlayerId: selectedTarget.id,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal mengirim vote');
      return;
    }

    setHasVoted(true);
    playVoteConfirm();
    triggerHaptic(25);
  };

  useEffect(() => {
    if (!state) return;
    if (state.gameType === 'GAME_ANJING') return;
    if (state.status === 'FINISHED') {
      const key = `finished_${state.completedRoundsCount}`;
      if (lastSoundKeyRef.current !== key) {
        lastSoundKeyRef.current = key;
        playAwardsFanfare();
        triggerHaptic([40, 30, 70]);
      }
      return;
    }
    const r = state.activeRound;
    if (!r) return;
    const key = `${r.id}_${r.status}`;
    if (lastSoundKeyRef.current === key) return;
    lastSoundKeyRef.current = key;
    if (r.status === 'VOTING') {
      playRoundStart();
    } else if (r.status === 'CLOSED') {
      playVotingClosed();
      playDrumroll();
    } else if (r.status === 'REVEALED') {
      playRevealFanfare(Boolean(r.result?.isTie));
      triggerHaptic([35, 30, 60]);
    }
  }, [state]);

  const activeRound = state?.activeRound ?? null;
  const myPlayer = playerId ? state?.players.find((p) => p.id === playerId) ?? null : null;
  const isDanger = state?.gameType === 'GAME_ANJING';
  const anjingRound = state?.anjing?.activeRound;
  const anjingStatus = anjingRound?.status;
  const suitIntensity =
    anjingRound &&
    Math.max(anjingRound.challengerSuitWins, anjingRound.answererSuitWins) >=
      anjingRound.suitTargetWins - 1
      ? 2
      : 1;
  const bgmMode: 'normal' | 'suit' | 'ducked' =
    isDanger && anjingStatus === 'SUIT_DUEL'
      ? 'suit'
      : activeRound?.status === 'CLOSED' ||
        activeRound?.status === 'REVEALED' ||
        (isDanger &&
          Boolean(
            anjingStatus &&
              ['CHALLENGE_OPEN', 'ENDED_SECRET', 'ENDED_REVEALED'].includes(anjingStatus)
          ))
      ? 'ducked'
      : 'normal';
  const showDangerVignette =
    isDanger &&
    Boolean(
      anjingStatus &&
        ['CHALLENGE_OPEN', 'SUIT_DUEL', 'ENDED_REVEALED'].includes(anjingStatus)
    );
  const confettiKey =
    state?.status === 'FINISHED'
      ? `awards_${state.completedRoundsCount}`
      : activeRound?.status === 'REVEALED'
      ? `reveal_${activeRound.id}`
      : null;

  return (
    <div className={isDanger ? 'danger-grid-bg relative min-h-[100dvh]' : 'relative min-h-[100dvh]'}>
    <AmbientBackdrop theme={isDanger ? 'danger' : 'arcade'} dangerVignette={showDangerVignette} />
    <main className="relative z-10 mx-auto max-w-2xl px-3 pb-28 pt-3 sm:px-4 sm:pt-4">
      <ConfettiBurst trigger={confettiKey} />
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className={`font-arcade text-xs ${isDanger ? 'text-red-400' : 'text-arcade-yellow'}`}>
            {isDanger ? 'GAME ANJING' : 'SI PALING'}
          </div>
          <div className="flex items-center gap-1.5 truncate text-xs text-white/70">
            <span>
              Room <span className={`font-bold ${isDanger ? 'text-orange-300' : 'text-arcade-blue'}`}>{roomCode}</span> |
            </span>
            <PlayerAvatar name={playerName || 'P'} avatarUrl={myPlayer?.avatarUrl} size="xs" />
            <span className="truncate font-bold text-white">{playerName}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <BgmControl defaultEnabled={false} compact mode={bgmMode} suitIntensity={suitIntensity} />
          <SoundToggle />
          <ConnectionBadge connected={connected} />
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-400/60 bg-rose-500/15 p-3 text-sm text-rose-200">
          {error}{' '}
          <Link href={`/join?code=${encodeURIComponent(roomCode)}`} className="underline">
            Join ulang
          </Link>
        </div>
      )}

      {state?.gameType === 'GAME_ANJING' && state.status === 'IN_PROGRESS' && state.anjing && (
        <AnjingPlayerView
          state={state}
          anjing={state.anjing}
          playerId={playerId}
          socket={socketRef.current}
          secretQuestionOverride={secretQuestionOverride}
        />
      )}

      {state?.gameType !== 'GAME_ANJING' && state?.status === 'FINISHED' && (
        <section className="pixel-card space-y-5 rounded-3xl p-6">
          <div className="text-center">
            <Trophy className="mx-auto h-10 w-10 text-arcade-yellow" />
            <h1 className="mt-2 font-arcade text-lg text-arcade-yellow">
              SI PALING AWARDS 2027
            </h1>
            <p className="mt-1 text-sm text-white/75">
              Terima kasih sudah bermain malam ini!
            </p>
          </div>

          <div className="space-y-3">
            {state.awards.map((award, idx) => {
              const awardWinners = award.winnerPlayerIds
                .map((id) => state.players.find((p) => p.id === id))
                .filter((p): p is NonNullable<typeof p> => Boolean(p));
              return (
              <div
                key={award.code}
                className="animate-slide-up rounded-2xl border border-arcade-purple/40 bg-arcade-bg/85 p-4"
                style={{ animationDelay: `${idx * 65}ms` }}
              >
                <div className="text-xs font-bold uppercase tracking-wider text-arcade-blue">
                  {award.title}
                </div>
                {awardWinners.length > 0 && (
                  <div className="mt-2 flex -space-x-2">
                    {awardWinners.slice(0, 4).map((winner) => (
                      <PlayerAvatar
                        key={winner.id}
                        name={winner.name}
                        avatarUrl={winner.avatarUrl}
                        size="sm"
                        className="border-arcade-yellow ring-2 ring-arcade-bg"
                      />
                    ))}
                  </div>
                )}
                <div className="mt-1.5 text-lg font-extrabold text-arcade-yellow">
                  {award.winnerNames.length > 0 ? award.winnerNames.join(' & ') : 'Belum ada data'}
                </div>
                <div className="mt-0.5 text-xs text-white/65">{award.description}</div>
              </div>
              );
            })}
          </div>
        </section>
      )}

      {state?.gameType !== 'GAME_ANJING' && state?.status === 'IN_PROGRESS' && !activeRound && (
        <section className="pixel-card rounded-3xl p-8 text-center">
          <Clock className="mx-auto h-10 w-10 text-arcade-blue animate-pulse" />
          <h1 className="mt-3 font-arcade text-base text-arcade-yellow">
            MENUNGGU PERTANYAAN
          </h1>
          <p className="mt-2 text-sm text-white/75">
            Host sedang memilih pertanyaan untuk ronde berikutnya...
          </p>
        </section>
      )}

      {state?.gameType !== 'GAME_ANJING' && state?.status === 'IN_PROGRESS' && activeRound && (
        <div className="space-y-3 sm:space-y-4">
          <section
            className={`pixel-card rounded-2xl p-4 sm:rounded-3xl sm:p-5 ${
              activeRound.status === 'VOTING' ? 'sticky top-2 z-10 backdrop-blur' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider sm:px-3 sm:text-xs ${
                  activeRound.questionCategory === 'KULI'
                    ? 'border-rose-400/75 bg-rose-500/20 text-rose-200'
                    : 'border-arcade-blue/50 bg-arcade-bg text-arcade-blue'
                }`}
              >
                Ronde {activeRound.roundNumber} |{' '}
                {activeRound.questionCategory === 'KULI'
                  ? 'Kuli (Rawan Baper)'
                  : CATEGORY_LABEL_MAP[activeRound.questionCategory] ?? activeRound.questionCategory}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80">
                <Users className="h-3.5 w-3.5 text-arcade-yellow" />
                {activeRound.votedCount}/{activeRound.totalPlayers} vote
              </span>
            </div>

            <h1 className="mt-2.5 text-lg font-extrabold leading-snug text-white sm:mt-4 sm:text-2xl">
              {activeRound.questionText}
            </h1>

            {activeRound.status === 'VOTING' && (
              <div className="mt-3 sm:mt-4">
                <CountdownTimer
                  endsAt={activeRound.endsAt}
                  serverNow={state.serverNow}
                  durationSeconds={activeRound.durationSeconds}
                  size="sm"
                />
              </div>
            )}
          </section>

          {activeRound.status === 'VOTING' && !hasVoted && (
            <>
              <section className="pixel-card rounded-3xl p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-arcade-purple">
                  Pilih 1 Orang (Boleh Pilih Diri Sendiri)
                </div>
                <ParticipantGrid
                  players={
                    state.players.some((p) => p.isClaimed)
                      ? state.players.filter((p) => p.isClaimed)
                      : state.players
                  }
                  selectedId={selectedTarget?.id ?? null}
                  onSelect={setSelectedTarget}
                  mode="vote"
                  myPlayerId={playerId}
                  disabled={submitting}
                />
              </section>

              <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
                <div className="mx-auto max-w-2xl">
                  <button
                    type="button"
                    disabled={!selectedTarget || submitting}
                    onClick={() => void handleSubmitVote()}
                    className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45 sm:text-base"
                  >
                    <Send className="h-5 w-5" />
                    {submitting
                      ? 'Mengirim Vote...'
                      : selectedTarget
                      ? `KIRIM VOTE: ${selectedTarget.name.toUpperCase()}`
                      : 'PILIH SATU NAMA DULU'}
                  </button>
                </div>
              </div>
            </>
          )}

          {activeRound.status === 'VOTING' && hasVoted && (
            <section className="pixel-card rounded-3xl border-emerald-400/60 p-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
              <h2 className="mt-3 font-arcade text-base text-emerald-300">
                VOTE TERKIRIM!
              </h2>
              <p className="mt-2 text-sm text-white/80">
                Vote kamu bersifat rahasia dan sudah dikunci. Tunggu teman lainnya selesai memilih.
              </p>
              <div className="mt-4 inline-block rounded-xl border border-arcade-blue/40 bg-arcade-bg px-4 py-2 text-sm font-bold text-arcade-blue">
                Progress: {activeRound.votedCount} / {activeRound.totalPlayers} peserta sudah vote
              </div>
            </section>
          )}

          {activeRound.status === 'CLOSED' && (
            <section className="pixel-card animate-shake rounded-3xl p-8 text-center">
              <div className="font-arcade text-base text-arcade-yellow animate-pulse">
                VOTING DITUTUP!
              </div>
              <p className="mt-2 text-sm text-arcade-blue">
                THE VOTES ARE IN... Lihat layar utama!
              </p>
            </section>
          )}

          {activeRound.status === 'REVEALED' && activeRound.result && (
            <section className="pixel-card space-y-3 rounded-3xl p-4 sm:p-5">
              <VotingLeaderboard result={activeRound.result} variant="mobile" />
              <p className="text-center text-xs text-white/60">
                Menunggu host lanjut ke ronde berikutnya...
              </p>
            </section>
          )}
        </div>
      )}
    </main>
    </div>
  );
}

export default function GamePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-arcade-purple">
          Memuat layar permainan...
        </div>
      }
    >
      <GamePageContent />
    </Suspense>
  );
}
