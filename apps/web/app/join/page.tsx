'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, ChevronDown, ChevronUp, LogIn, RefreshCw, Trash2 } from 'lucide-react';
import { SOCKET_EVENTS, type PlayerPublic, type RoomStateDTO } from '@sipaling/shared';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { ParticipantGrid } from '@/components/ParticipantGrid';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { getRoomStateApi } from '@/lib/api';
import { compressAvatarFile } from '@/lib/image';
import { playTap } from '@/lib/sfx';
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
  const [customName, setCustomName] = useState('');
  const [showPresetList, setShowPresetList] = useState(false);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [savedSessionName, setSavedSessionName] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarSelected = async (file: File | null) => {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const dataUrl = await compressAvatarFile(file);
      setAvatarPreview(dataUrl);
      playTap();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Gagal memproses foto');
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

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
      setCustomName('');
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
    const trimmedCustom = customName.trim();
    if (!reconnectToken && !selectedPlayer && !trimmedCustom) {
      setError('Tulis namamu atau pilih dari daftar terlebih dahulu.');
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
        playerName: !playerIdOverride && !selectedPlayer ? trimmedCustom : undefined,
        playerToken: reconnectToken,
        avatarDataUrl: avatarPreview ?? undefined,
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
  const activeJoinName = (selectedPlayer?.name ?? customName).trim();

  return (
    <main className="mx-auto min-h-[100dvh] max-w-3xl px-3 pb-28 pt-4 sm:px-4 sm:py-8">
      <div className="mb-3 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-arcade-purple hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Beranda
        </Link>
        {activeCode && <ConnectionBadge connected={connected} />}
      </div>

      <div className="pixel-card space-y-4 rounded-3xl p-4 sm:space-y-6 sm:p-8">
        <div>
          <h1 className="font-arcade text-lg text-arcade-yellow sm:text-2xl">JOIN GAME</h1>
          <p className="mt-1 text-xs text-white/75 sm:mt-2 sm:text-sm">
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
            inputMode="text"
            autoCapitalize="characters"
            autoCorrect="off"
            value={roomCodeInput}
            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            placeholder="KODE ROOM"
            maxLength={10}
            className="min-w-0 flex-1 rounded-xl border-2 border-arcade-purple/50 bg-arcade-bg px-3.5 py-2.5 text-base font-bold uppercase tracking-widest text-arcade-yellow placeholder:font-normal placeholder:tracking-normal placeholder:text-white/35 focus:border-arcade-blue focus:outline-none sm:px-4 sm:py-3"
          />
          <button
            type="submit"
            disabled={loading || !roomCodeInput.trim()}
            className="pixel-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-arcade-blue bg-arcade-blue/20 px-4 py-2.5 text-sm font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Cek
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-rose-400/60 bg-rose-500/15 px-3.5 py-2.5 text-sm font-medium text-rose-200">
            {error}
          </div>
        )}

        {savedSession && roomState && (
          <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-emerald-400/50 bg-emerald-500/10 p-3.5 sm:flex-row sm:items-center sm:p-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Sesi Sebelumnya Ditemukan
              </div>
              <div className="mt-0.5 text-sm text-white">
                Lanjutkan sebagai{' '}
                <span className="font-bold text-arcade-yellow">{savedSessionName}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={joining}
              onClick={() => void handleJoin(savedSession.playerToken, savedSession.playerId)}
              className="pixel-btn w-full rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-extrabold text-arcade-bg hover:bg-emerald-300 sm:w-auto"
            >
              Lanjutkan Sesi
            </button>
          </div>
        )}

        {roomState && (
          <div className="space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-arcade-purple/30 pb-2.5">
              <div>
                <span className="text-xs uppercase tracking-wider text-arcade-purple">Room</span>
                <span className="ml-2 font-arcade text-sm text-arcade-yellow sm:text-base">
                  {roomState.code}
                </span>
              </div>
              <div className="text-xs font-semibold text-arcade-blue">
                {roomState.claimedCount} peserta sudah join
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-arcade-purple/40 bg-arcade-bg/80 p-3 sm:gap-4 sm:p-4">
              <PlayerAvatar
                name={activeJoinName || savedSessionName || 'Kamu'}
                avatarUrl={avatarPreview ?? selectedPlayer?.avatarUrl ?? null}
                size="lg"
                className="border-arcade-blue/70"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-arcade-yellow">
                  Foto Profil (Opsional)
                </div>
                <p className="mt-0.5 text-[11px] text-white/65 sm:text-xs">
                  Opsional - otomatis dipotong kotak dan tampil di lobby &amp; leaderboard.
                </p>
                {avatarError && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-300">{avatarError}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarSelected(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={avatarBusy || joining}
                    onClick={() => fileInputRef.current?.click()}
                    className="pixel-btn inline-flex items-center gap-1.5 rounded-xl border border-arcade-blue/70 bg-arcade-blue/20 px-3 py-1.5 text-xs font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg disabled:opacity-50"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {avatarBusy ? 'Memproses...' : 'Pilih Foto / Kamera'}
                  </button>
                  {avatarPreview && (
                    <button
                      type="button"
                      disabled={joining}
                      onClick={() => setAvatarPreview(null)}
                      className="pixel-btn inline-flex items-center gap-1 rounded-xl border border-rose-400/50 bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-arcade-purple/40 bg-arcade-bg/80 p-3 sm:p-4">
              <label
                htmlFor="custom-player-name"
                className="block text-xs font-extrabold uppercase tracking-wider text-arcade-yellow"
              >
                Tulis Namamu Sendiri
              </label>
              <input
                id="custom-player-name"
                type="text"
                maxLength={40}
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  setSelectedPlayer(null);
                }}
                placeholder="Ketik namamu (misal: Budi)..."
                className="w-full rounded-xl border-2 border-arcade-purple/50 bg-arcade-bg px-3.5 py-2.5 text-base font-bold text-white placeholder:font-normal placeholder:text-white/35 focus:border-arcade-blue focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPresetList((prev) => !prev)}
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-bold text-arcade-blue hover:text-white"
              >
                {showPresetList ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {showPresetList
                  ? 'Sembunyikan Daftar Nama'
                  : `Atau Pilih dari Daftar Nama (${roomState.totalPlayers})`}
              </button>
            </div>

            {showPresetList && (
              <ParticipantGrid
                players={roomState.players}
                selectedId={selectedPlayer?.id ?? null}
                onSelect={(player) => {
                  setSelectedPlayer(player);
                  setCustomName(player.name);
                }}
                mode="join"
                disabled={joining}
              />
            )}
          </div>
        )}
      </div>

      {roomState && (
        <div className="pb-safe fixed bottom-0 left-0 right-0 z-20 border-t border-arcade-purple/40 bg-arcade-bg/95 px-3 pt-2.5 backdrop-blur">
          <div className="mx-auto max-w-3xl">
            <button
              type="button"
              disabled={!activeJoinName || joining}
              onClick={() => void handleJoin()}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40 sm:text-base"
            >
              <LogIn className="h-5 w-5" />
              {joining
                ? 'Menghubungkan...'
                : activeJoinName
                ? `GABUNG SEBAGAI ${activeJoinName.toUpperCase()}`
                : 'TULIS ATAU PILIH NAMAMU'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center text-sm text-arcade-purple">
          Memuat halaman join...
        </div>
      }
    >
      <JoinPageContent />
    </Suspense>
  );
}
