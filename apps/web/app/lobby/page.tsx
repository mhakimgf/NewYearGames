'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Users } from 'lucide-react';
import { SOCKET_EVENTS, type RoomStateDTO } from '@sipaling/shared';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { QRCodeCard } from '@/components/QRCodeCard';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import { getLastRoomCode, loadPlayerSession } from '@/lib/storage';

function LobbyPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomCode = (searchParams.get('code') ?? getLastRoomCode() ?? '').toUpperCase();

  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myName, setMyName] = useState<string | null>(null);

  useEffect(() => {
    if (!roomCode) {
      router.replace('/join');
      return;
    }

    const session = loadPlayerSession(roomCode);
    setMyName(session?.playerName ?? null);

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

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 sm:py-8">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/join"
          className="inline-flex items-center gap-2 text-sm font-semibold text-arcade-purple hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Ganti Nama / Room
        </Link>
        <ConnectionBadge connected={connected} />
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-400/60 bg-rose-500/15 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <div className="space-y-4">
          {roomCode && <QRCodeCard roomCode={roomCode} size={200} />}
          {myName && (
            <div className="pixel-card rounded-2xl p-4 text-center">
              <div className="text-xs uppercase tracking-wider text-arcade-purple">Kamu Masuk Sebagai</div>
              <div className="mt-1 text-xl font-extrabold text-arcade-yellow">{myName}</div>
              <p className="mt-2 text-xs text-white/70">
                Menunggu host menekan tombol Mulai Game...
              </p>
            </div>
          )}
        </div>

        <div className="pixel-card rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arcade-purple/30 pb-4">
            <div>
              <h1 className="font-arcade text-lg text-arcade-yellow sm:text-xl">LOBBY</h1>
              <p className="mt-1 text-xs text-white/70">
                Siap-siap! Layar akan otomatis pindah saat game dimulai.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-arcade-blue/40 bg-arcade-bg px-3 py-1.5 text-sm font-bold text-arcade-blue">
              <Users className="h-4 w-4" />
              {state?.connectedCount ?? 0} / {state?.totalPlayers ?? 24} Online
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {(state?.players ?? []).map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                  p.isConnected
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-white'
                    : p.isClaimed
                    ? 'border-amber-400/40 bg-amber-500/10 text-white/80'
                    : 'border-white/10 bg-arcade-bg/60 text-white/45'
                }`}
              >
                <span className="truncate">{p.name}</span>
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    p.isConnected
                      ? 'bg-emerald-400'
                      : p.isClaimed
                      ? 'bg-amber-400'
                      : 'bg-white/20'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LobbyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-arcade-purple">
          Memuat lobby...
        </div>
      }
    >
      <LobbyPageContent />
    </Suspense>
  );
}
