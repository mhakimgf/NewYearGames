'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, Monitor, Sparkles, Trophy, Users } from 'lucide-react';
import { CATEGORY_LABEL_MAP } from '@sipaling/config';
import {
  SOCKET_EVENTS,
  type RoomStateDTO,
  type VotingProgressDTO,
} from '@sipaling/shared';
import { AmbientBackdrop } from '@/components/AmbientBackdrop';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { BgmControl } from '@/components/BgmControl';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { CountdownTimer } from '@/components/CountdownTimer';
import { QRCodeCard } from '@/components/QRCodeCard';
import { SoundToggle } from '@/components/SoundToggle';
import { AnjingDisplayView } from '@/components/anjing/AnjingDisplayView';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import {
  playAwardsFanfare,
  playDrumroll,
  playJoinBlip,
  playRevealFanfare,
  playRoundStart,
  playVotePop,
  playVotingClosed,
} from '@/lib/sfx';
import { getLastRoomCode } from '@/lib/storage';

function DisplayPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlCode = (searchParams.get('code') ?? '').toUpperCase();

  const [codeInput, setCodeInput] = useState(urlCode || getLastRoomCode());
  const [activeCode, setActiveCode] = useState(urlCode);
  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSoundKeyRef = useRef<string>('');
  const prevConnectedRef = useRef<number | null>(null);
  const prevVoteKeyRef = useRef<string>('');

  useEffect(() => {
    if (!state) return;
    if (prevConnectedRef.current !== null && state.connectedCount > prevConnectedRef.current) {
      playJoinBlip();
    }
    prevConnectedRef.current = state.connectedCount;

    if (state.gameType === 'GAME_ANJING') return;
    if (state.status === 'FINISHED') {
      const key = `finished_${state.completedRoundsCount}`;
      if (lastSoundKeyRef.current !== key) {
        lastSoundKeyRef.current = key;
        playAwardsFanfare();
      }
      return;
    }
    const r = state.activeRound;
    if (!r) return;

    if (r.status === 'VOTING') {
      const voteKey = `${r.id}_${r.votedCount}`;
      if (prevVoteKeyRef.current && prevVoteKeyRef.current !== voteKey && r.votedCount > 0) {
        const [prevId, prevCountStr] = prevVoteKeyRef.current.split('_');
        if (prevId === r.id && r.votedCount > Number(prevCountStr)) {
          playVotePop(r.votedCount, r.totalPlayers);
        }
      }
      prevVoteKeyRef.current = voteKey;
    }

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
    }
  }, [state]);

  useEffect(() => {
    setActiveCode(urlCode);
    if (urlCode) setCodeInput(urlCode);
  }, [urlCode]);

  useEffect(() => {
    if (!activeCode) return;
    const socket = createArcadeSocket();

    const connectDisplay = async () => {
      const res = await emitWithAck<{ state: RoomStateDTO }>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'display',
        roomCode: activeCode,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Room tidak ditemukan');
        return;
      }
      setError(null);
      setState(res.data.state);
    };

    socket.on('connect', () => {
      setConnected(true);
      void connectDisplay();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on(SOCKET_EVENTS.ROOM_STATE, (nextState: RoomStateDTO) => {
      setState(nextState);
    });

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
    };
  }, [activeCode]);

  if (!activeCode) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 py-10">
        <div className="pixel-card w-full space-y-5 rounded-3xl p-8 text-center">
          <Monitor className="mx-auto h-10 w-10 text-arcade-blue" />
          <h1 className="font-arcade text-xl text-arcade-yellow">MAIN DISPLAY</h1>
          <p className="text-sm text-white/75">
            Masukkan kode room untuk menampilkan layar proyektor SI PALING.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = codeInput.trim().toUpperCase();
              if (clean) {
                router.push(`/display?code=${encodeURIComponent(clean)}`);
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="KODE ROOM"
              className="flex-1 rounded-xl border-2 border-arcade-purple/50 bg-arcade-bg px-4 py-3 font-arcade text-sm uppercase tracking-widest text-arcade-yellow focus:border-arcade-blue focus:outline-none"
            />
            <button
              type="submit"
              className="pixel-btn rounded-xl bg-arcade-yellow px-5 py-3 text-sm font-extrabold text-arcade-bg"
            >
              Tampilkan
            </button>
          </form>
          <Link href="/" className="inline-block text-xs text-arcade-purple hover:text-white">
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  const activeRound = state?.activeRound ?? null;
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
    <div className={isDanger ? 'danger-grid-bg relative min-h-screen' : 'relative min-h-screen'}>
    <AmbientBackdrop
      theme={isDanger ? 'danger' : 'arcade'}
      scanlines
      dangerVignette={showDangerVignette}
    />
    <main className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-6">
      <ConfettiBurst trigger={confettiKey} />
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span
            className={`font-arcade text-xl sm:text-2xl ${
              isDanger ? 'text-red-400' : 'text-arcade-yellow'
            }`}
          >
            {isDanger ? 'GAME ANJING' : 'SI PALING'}
          </span>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-widest ${
              isDanger
                ? 'border-red-500/60 bg-danger-surface text-red-300'
                : 'border-arcade-blue/50 bg-arcade-surface text-arcade-blue'
            }`}
          >
            {isDanger ? 'Danger Mode 2027' : 'New Year Arcade 2027'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`rounded-xl border px-4 py-1.5 text-sm font-bold ${
              isDanger
                ? 'border-red-500/50 bg-danger-surface'
                : 'border-arcade-purple/50 bg-arcade-surface'
            }`}
          >
            ROOM:{' '}
            <span className={`font-arcade ${isDanger ? 'text-red-400' : 'text-arcade-yellow'}`}>
              {activeCode}
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-arcade-blue/40 bg-arcade-surface px-3 py-1.5 text-sm font-bold text-arcade-blue">
            <Users className="h-4 w-4" />
            {state?.connectedCount ?? 0} / {state?.totalPlayers ?? 24}
          </div>
          <BgmControl defaultEnabled showVolume mode={bgmMode} suitIntensity={suitIntensity} />
          <SoundToggle />
          <ConnectionBadge connected={connected} />
        </div>
      </header>

      {error && (
        <div className="mb-6 rounded-2xl border border-rose-400/60 bg-rose-500/15 p-4 text-center text-rose-200">
          {error}
        </div>
      )}

      {state?.status === 'LOBBY' && (
        <section className="grid flex-1 items-center gap-8 md:grid-cols-[320px_1fr]">
          <QRCodeCard roomCode={activeCode} size={260} />
          <div className="pixel-card rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-arcade-purple/30 pb-4">
              <h2 className="font-arcade text-xl text-arcade-yellow">PESERTA LOBBY</h2>
              <span className="text-lg font-extrabold text-arcade-blue">
                {state.claimedCount} / {state.totalPlayers} Join
              </span>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4">
              {state.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border-2 px-3 py-3 text-base font-bold ${
                    p.isConnected
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : p.isClaimed
                      ? 'border-amber-400/60 bg-amber-500/10 text-white/80'
                      : 'border-white/10 bg-arcade-bg/60 text-white/40'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  <span
                    className={`h-3 w-3 shrink-0 rounded-full ${
                      p.isConnected
                        ? 'bg-emerald-400'
                        : p.isClaimed
                        ? 'bg-amber-400'
                        : 'bg-white/15'
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {state?.gameType === 'GAME_ANJING' && state.status !== 'LOBBY' && state.anjing && (
        <AnjingDisplayView anjing={state.anjing} />
      )}

      {state?.gameType !== 'GAME_ANJING' && state?.status === 'IN_PROGRESS' && !activeRound && (
        <section className="pixel-card flex flex-1 flex-col items-center justify-center rounded-3xl p-10 text-center">
          <Sparkles className="h-14 w-14 text-arcade-yellow animate-pulse" />
          <h2 className="mt-4 font-arcade text-2xl text-arcade-yellow sm:text-3xl">
            BERSIAP UNTUK RONDE BERIKUTNYA!
          </h2>
          <p className="mt-3 text-lg text-white/80">
            Host sedang memilih pertanyaan selanjutnya...
          </p>
          <div className="mt-6 text-sm font-semibold text-arcade-blue">
            Ronde selesai: {state.completedRoundsCount}
          </div>
        </section>
      )}

      {state?.gameType !== 'GAME_ANJING' && state?.status === 'IN_PROGRESS' && activeRound && (
        <section className="flex flex-1 flex-col justify-center gap-6">
          <div className="pixel-card rounded-3xl p-8 text-center sm:p-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-arcade-blue/50 bg-arcade-bg px-4 py-1.5 text-sm font-bold uppercase tracking-widest text-arcade-blue">
              Ronde {activeRound.roundNumber} |{' '}
              {CATEGORY_LABEL_MAP[activeRound.questionCategory] ?? activeRound.questionCategory}
            </div>

            <h1 className="mt-6 text-3xl font-extrabold leading-tight text-white sm:text-5xl">
              {activeRound.questionText}
            </h1>

            {activeRound.status === 'VOTING' && (
              <div className="mx-auto mt-8 max-w-3xl space-y-6">
                <CountdownTimer
                  endsAt={activeRound.endsAt}
                  serverNow={state.serverNow}
                  durationSeconds={activeRound.durationSeconds}
                  size="xl"
                  enableTickSound
                />

                <div className="rounded-2xl border border-arcade-purple/40 bg-arcade-bg/85 p-4">
                  <div className="flex items-center justify-between text-base font-bold">
                    <span className="text-arcade-blue">Progress Voting</span>
                    <span className="font-arcade text-lg text-arcade-yellow">
                      {activeRound.votedCount} / {activeRound.totalPlayers}
                    </span>
                  </div>
                  <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-arcade-surface">
                    <div
                      className="h-full bg-gradient-to-r from-arcade-purple to-arcade-blue transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          (activeRound.votedCount / Math.max(1, activeRound.totalPlayers)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeRound.status === 'CLOSED' && (
              <div className="animate-shake mt-10 space-y-3">
                <div className="font-arcade text-2xl text-arcade-yellow animate-pulse sm:text-4xl">
                  VOTING DITUTUP!
                </div>
                <div className="text-xl font-bold text-arcade-blue">
                  THE VOTES ARE IN... ({activeRound.votedCount} suara masuk)
                </div>
              </div>
            )}

            {activeRound.status === 'REVEALED' && activeRound.result && (
              <div className="mt-8 animate-arcade-pop space-y-6">
                <div className="animate-arcade-glow rounded-3xl border-2 border-arcade-yellow bg-arcade-bg/90 p-6 shadow-neon-yellow">
                  <div className="text-sm font-bold uppercase tracking-widest text-arcade-blue">
                    {activeRound.result.isTie
                      ? 'SERI! PEMENANG BERSAMA'
                      : 'PEMENANG KATEGORI'}
                  </div>
                  <div className="mt-3 font-arcade text-3xl leading-relaxed text-arcade-yellow sm:text-5xl">
                    {activeRound.result.winners.length > 0
                      ? activeRound.result.winners.map((w) => w.name).join(' & ')
                      : 'Belum Ada Vote'}
                  </div>
                  <div className="mt-3 text-lg font-bold text-white">
                    {activeRound.result.winnerVoteCount} suara (Total{' '}
                    {activeRound.result.totalVotes} vote)
                  </div>
                </div>

                {activeRound.result.rankings.length > 0 && (
                  <div className="mx-auto max-w-2xl space-y-2.5 text-left">
                    {activeRound.result.rankings.slice(0, 5).map((entry, idx) => {
                      const pct =
                        activeRound.result!.totalVotes > 0
                          ? Math.round((entry.votes / activeRound.result!.totalVotes) * 100)
                          : 0;
                      return (
                        <div
                          key={entry.playerId}
                          className="animate-slide-up rounded-xl border border-arcade-purple/30 bg-arcade-bg/80 p-3"
                          style={{ animationDelay: `${idx * 90}ms` }}
                        >
                          <div className="flex items-center justify-between text-base font-bold">
                            <span>
                              #{idx + 1} {entry.name}
                            </span>
                            <span className="text-arcade-yellow">
                              {entry.votes} suara ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-arcade-surface">
                            <div
                              className="animate-bar-grow h-full bg-gradient-to-r from-arcade-purple to-arcade-blue"
                              style={{ width: `${pct}%`, animationDelay: `${idx * 90 + 120}ms` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {state?.status === 'FINISHED' && (
        <section className="pixel-card animate-arcade-pop rounded-3xl p-8">
          <div className="text-center">
            <Trophy className="mx-auto h-12 w-12 text-arcade-yellow" />
            <h1 className="mt-3 font-arcade text-2xl text-arcade-yellow sm:text-4xl">
              SI PALING AWARDS 2027
            </h1>
            <p className="mt-2 text-base text-arcade-blue">
              Penghargaan Spesial Malam Tahun Baru ({state.completedRoundsCount} Ronde)
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {state.awards.map((award, idx) => (
              <div
                key={award.code}
                className="animate-slide-up flex flex-col justify-between rounded-2xl border-2 border-arcade-purple/50 bg-arcade-bg/90 p-4"
                style={{ animationDelay: `${idx * 80}ms` }}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-arcade-blue">
                    <Award className="h-4 w-4 text-arcade-yellow" />
                    {award.title}
                  </div>
                  <div className="mt-3 text-xl font-extrabold text-arcade-yellow">
                    {award.winnerNames.length > 0 ? award.winnerNames.join(' & ') : '-'}
                  </div>
                </div>
                <p className="mt-3 text-xs text-white/65">{award.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
    </div>
  );
}

export default function DisplayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-arcade-purple">
          Memuat main display...
        </div>
      }
    >
      <DisplayPageContent />
    </Suspense>
  );
}
