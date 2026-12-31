'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronDown, ChevronUp, QrCode, Users } from 'lucide-react';
import { SOCKET_EVENTS, type RoomStateDTO } from '@sipaling/shared';
import { AmbientBackdrop } from '@/components/AmbientBackdrop';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { QRCodeCard } from '@/components/QRCodeCard';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import { playJoinBlip } from '@/lib/sfx';
import { getLastRoomCode, loadPlayerSession } from '@/lib/storage';

function LobbyPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get('code') ?? getLastRoomCode() ?? '').toUpperCase();

  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myName, setMyName] = useState<string | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [showMobileQr, setShowMobileQr] = useState(false);
  const prevConnectedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!state) return;
    if (prevConnectedRef.current !== null && state.connectedCount > prevConnectedRef.current) {
      playJoinBlip();
    }
    prevConnectedRef.current = state.connectedCount;
  }, [state]);

  useEffect(() => {
    if (!roomCode) {
      router.replace('/join');
      return;
    }

    const session = loadPlayerSession(roomCode);
    setMyName(session?.playerName ?? null);
    setMyPlayerId(session?.playerId ?? null);

    const socket = createArcadeSocket();

    const joinRoom = async () => {
      const payload = session
        ? {
            role: 'player' as const,
            roomCode,
            playerId: session.playerId,
            playerToken: session.playerToken,
          }
        : {
            role: 'display' as const,
            roomCode,
          };

      const res = await emitWithAck<{ state: RoomStateDTO }>(
        socket,
        SOCKET_EVENTS.ROOM_JOIN,
        payload
      );
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Gagal terhubung ke lobby');
        return;
      }

      setState(res.data.state);
      if (res.data.state.status !== 'LOBBY') {
        router.replace(`/game?code=${encodeURIComponent(roomCode)}`);
      }
    };

    socket.on('connect', () => {
      setConnected(true);
      void joinRoom();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on(SOCKET_EVENTS.ROOM_STATE, (nextState: RoomStateDTO) => {
      setState(nextState);
      if (nextState.status !== 'LOBBY') {
        router.replace(`/game?code=${encodeURIComponent(roomCode)}`);
      }
    });

    socket.on(SOCKET_EVENTS.GAME_START, () => {
      router.replace(`/game?code=${encodeURIComponent(roomCode)}`);
    });

    return () => {
      socket.disconnect();
    };
  }, [roomCode, router]);

  const isDanger = state?.gameType === 'GAME_ANJING';
  const myPlayer = myPlayerId
    ? state?.players.find((p) => p.id === myPlayerId) ?? null
    : null;

  return (
    <div className={isDanger ? 'danger-grid-bg relative min-h-[100dvh]' : 'relative min-h-[100dvh]'}>
      <AmbientBackdrop theme={isDanger ? 'danger' : 'arcade'} />
      <main className="relative z-10 mx-auto max-w-4xl px-3 py-4 sm:px-4 sm:py-8">
      <div className="mb-3 flex items-center justify-between">
        <Link
          href="/join"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-arcade-purple hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Ganti Nama / Room
        </Link>
        <ConnectionBadge connected={connected} />
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-400/60 bg-rose-500/15 p-3.5 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[260px_1fr] md:gap-6">
        <div className="space-y-3">
          {myName && (
            <div className="pixel-card rounded-2xl p-4 text-center">
              <div className="flex items-center justify-between gap-2 md:block">
                <div className="flex items-center gap-2.5 text-left md:flex-col md:items-center md:gap-1.5 md:text-center">
                  <PlayerAvatar
                    name={myName}
                    avatarUrl={myPlayer?.avatarUrl}
                    size="md"
                    className="border-arcade-yellow"
                  />
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-arcade-purple">
                      Kamu Masuk Sebagai
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold text-arcade-yellow sm:text-xl">
                      {myName}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-lg border px-2.5 py-1 font-arcade text-xs md:mt-2 md:inline-block ${
                    isDanger
                      ? 'border-red-500/60 bg-danger-bg text-red-400'
                      : 'border-arcade-blue/40 bg-arcade-bg text-arcade-blue'
                  }`}
                >
                  {isDanger ? 'GAME ANJING' : 'SI PALING'}
                </span>
              </div>
              <p className="mt-2 text-xs text-white/70">
                Layar otomatis pindah saat host memulai game...
              </p>
            </div>
          )}

          {roomCode && (
            <>
              <button
                type="button"
                onClick={() => setShowMobileQr((prev) => !prev)}
                className="pixel-btn flex w-full items-center justify-between rounded-2xl border border-arcade-purple/40 bg-arcade-surface/80 px-4 py-3 text-xs font-bold text-arcade-blue md:hidden"
              >
                <span className="inline-flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-arcade-yellow" />
                  Tampilkan QR untuk Teman ({roomCode})
                </span>
                {showMobileQr ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              <div className={`${showMobileQr ? 'block' : 'hidden'} md:block`}>
                <QRCodeCard roomCode={roomCode} size={190} />
              </div>
            </>
          )}
        </div>

        <div className="pixel-card rounded-3xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arcade-purple/30 pb-3 sm:pb-4">
            <div>
              <h1 className="font-arcade text-base text-arcade-yellow sm:text-xl">LOBBY</h1>
              <p className="mt-0.5 text-xs text-white/70">
                Room <span className="font-bold text-arcade-yellow">{roomCode}</span>
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-blue/40 bg-arcade-bg px-3 py-1.5 text-xs font-bold text-arcade-blue sm:text-sm">
              <Users className="h-4 w-4" />
              {state?.connectedCount ?? 0} / {state?.claimedCount ?? 0} Online
            </div>
          </div>

          {(() => {
            const joinedPlayers = (state?.players ?? []).filter((p) => p.isClaimed);
            if (joinedPlayers.length === 0) {
              return (
                <div className="py-8 text-center text-sm text-white/70">
                  Belum ada peserta yang join...
                </div>
              );
            }
            return (
              <div className="mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-2.5 md:grid-cols-4">
                {joinedPlayers.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold sm:px-2.5 sm:py-2 sm:text-sm ${
                      p.isConnected
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-white'
                        : 'border-amber-400/40 bg-amber-500/10 text-white/80'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="xs" />
                      <span className="truncate">{p.name}</span>
                    </div>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5 ${
                        p.isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </main>
    </div>
  );
}

export default function LobbyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center text-sm text-arcade-purple">
          Memuat lobby...
        </div>
      }
    >
      <LobbyPageContent />
    </Suspense>
  );
}
