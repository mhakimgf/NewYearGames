'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, LogIn, RefreshCw } from 'lucide-react';
import { SOCKET_EVENTS, type PlayerPublic, type RoomStateDTO } from '@sipaling/shared';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { ParticipantGrid } from '@/components/ParticipantGrid';
import { getRoomStateApi } from '@/lib/api';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import { getLastRoomCode, loadPlayerSession, savePlayerSession } from '@/lib/storage';

function JoinPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCode = (searchParams.get('code') ?? getLastRoomCode() ?? '').toUpperCase();
  const [roomCodeInput, setRoomCodeInput] = useState(initialCode);
  const [activeCode, setActiveCode] = useState(initialCode);
  const [roomState, setRoomState] = useState<RoomStateDTO | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerPublic | null>(null);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [savedSessionName, setSavedSessionName] = useState<string | null>(null);

  const fetchRoom = useCallback(async (codeToLoad: string) => {
    const clean = codeToLoad.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const saved = loadPlayerSession(clean);
      setSavedSessionName(saved?.playerName ?? null);
      const state = await getRoomStateApi(clean, saved?.playerToken);
      setRoomState(state);
      setActiveCode(clean);
      setSelectedPlayer(null);
    } catch (err) {
      setRoomState(null);
      setError(err instanceof Error ? err.message : 'Room tidak ditemukan');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      void fetchRoom(initialCode);
    }
  }, [initialCode, fetchRoom]);

  useEffect(() => {
    if (!activeCode) return;
    const socket = createArcadeSocket();

    socket.on('connect', () => {
      setConnected(true);
      void emitWithAck(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'display',
        roomCode: activeCode,
      });
    });

    socket.on('disconnect', () => setConnected(false));
    socket.on(SOCKET_EVENTS.ROOM_STATE, (nextState: RoomStateDTO) => {
      setRoomState(nextState);
    });

    return () => {
      socket.disconnect();
    };
  }, [activeCode]);

  const handleJoin = async (reconnectToken?: string, playerIdOverride?: string) => {
    if (!activeCode) return;
    if (!reconnectToken && !selectedPlayer) {
      setError('Pilih namamu terlebih dahulu.');
      return;
    }

    setJoining(true);
    setError(null);

    const socket = createArcadeSocket();
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Koneksi ke server timeout')), 8000);
        socket.on('connect', () => {
          clearTimeout(timer);
          resolve();
        });
        socket.on('connect_error', () => {
          clearTimeout(timer);
          reject(new Error('Tidak dapat terhubung ke server game'));
        });
      });

      const res = await emitWithAck<{
        playerId: string;
        playerName: string;
        playerToken: string;
        state: RoomStateDTO;
      }>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode: activeCode,
        playerId: playerIdOverride ?? selectedPlayer?.id,
        playerToken: reconnectToken,
      });

      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Gagal masuk ke room');
      }

      savePlayerSession({
        roomCode: activeCode,
        playerId: res.data.playerId,
        playerName: res.data.playerName,
        playerToken: res.data.playerToken,
      });

      const targetRoute =
        res.data.state.status === 'LOBBY'
          ? `/lobby?code=${encodeURIComponent(activeCode)}`
          : `/game?code=${encodeURIComponent(activeCode)}`;

      socket.disconnect();
      router.push(targetRoute);
    } catch (err) {
      socket.disconnect();
      setError(err instanceof Error ? err.message : 'Gagal bergabung');
    } finally {
      setJoining(false);
    }
  };

  const savedSession = activeCode ? loadPlayerSession(activeCode) : null;

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-10">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-arcade-purple hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Beranda
        </Link>
        {activeCode && <ConnectionBadge connected={connected} />}
      </div>

      <div className="pixel-card space-y-6 rounded-3xl p-5 sm:p-8">
        <div>
          <h1 className="font-arcade text-xl text-arcade-yellow sm:text-2xl">JOIN GAME</h1>
          <p className="mt-2 text-sm text-white/75">
            Masukkan kode room dari layar utama, lalu pilih namamu.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchRoom(roomCodeInput);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={roomCodeInput}
            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            placeholder="KODE ROOM (CONTOH: AB12CD)"
            maxLength={10}
            className="flex-1 rounded-xl border-2 border-arcade-purple/50 bg-arcade-bg px-4 py-3 font-arcade text-sm uppercase tracking-widest text-arcade-yellow placeholder:font-sans placeholder:tracking-normal placeholder:text-white/35 focus:border-arcade-blue focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !roomCodeInput.trim()}
            className="pixel-btn inline-flex items-center gap-2 rounded-xl border-2 border-arcade-blue bg-arcade-blue/20 px-4 py-3 text-sm font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Cek
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-rose-400/60 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-200">
            {error}
          </div>
        )}

        {savedSession && roomState && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Sesi Sebelumnya Ditemukan
              </div>
              <div className="mt-0.5 text-sm text-white">
                Lanjutkan sebagai <span className="font-bold text-arcade-yellow">{savedSessionName}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={joining}
              onClick={() => void handleJoin(savedSession.playerToken, savedSession.playerId)}
              className="pixel-btn rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-extrabold text-arcade-bg hover:bg-emerald-300"
            >
              Lanjutkan Sesi
            </button>
          </div>
        )}

        {roomState && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arcade-purple/30 pb-3">
              <div>
                <span className="text-xs uppercase tracking-wider text-arcade-purple">Room</span>
                <span className="ml-2 font-arcade text-base text-arcade-yellow">
                  {roomState.code}
                </span>
              </div>
              <div className="text-xs font-semibold text-arcade-blue">
                {roomState.claimedCount} / {roomState.totalPlayers} nama sudah terisi
              </div>
            </div>

            <ParticipantGrid
              players={roomState.players}
              selectedId={selectedPlayer?.id ?? null}
              onSelect={setSelectedPlayer}
              mode="join"
              disabled={joining}
            />

            <button
              type="button"
              disabled={!selectedPlayer || joining}
              onClick={() => void handleJoin()}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-4 text-base font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <LogIn className="h-5 w-5" />
              {joining
                ? 'Menghubungkan...'
                : selectedPlayer
                ? `GABUNG SEBAGAI ${selectedPlayer.name.toUpperCase()}`
                : 'PILIH NAMAMU DI ATAS'}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-arcade-purple">
          Memuat halaman join...
        </div>
      }
    >
      <JoinPageContent />
    </Suspense>
  );
}
