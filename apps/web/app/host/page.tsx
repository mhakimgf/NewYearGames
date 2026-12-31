'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  Square,
  Trash2,
  Trophy,
  Unlock,
} from 'lucide-react';
import { CATEGORY_LABEL_MAP, QUESTION_CATEGORIES } from '@sipaling/config';
import {
  SOCKET_EVENTS,
  type GameType,
  type QuestionCategory,
  type QuestionDTO,
  type RoomStateDTO,
  type VotingProgressDTO,
} from '@sipaling/shared';
import { ConnectionBadge } from '@/components/ConnectionBadge';
import { BgmControl } from '@/components/BgmControl';
import { CountdownTimer } from '@/components/CountdownTimer';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { QRCodeCard } from '@/components/QRCodeCard';
import { AnjingHostPanel } from '@/components/anjing/AnjingHostPanel';
import {
  addPlayerApi,
  createQuestionApi,
  createRoomApi,
  deleteQuestionApi,
  listQuestionsApi,
  releasePlayerApi,
  removePlayerApi,
  renamePlayerApi,
  updateQuestionApi,
  verifyHostApi,
} from '@/lib/api';
import { createArcadeSocket, emitWithAck } from '@/lib/socket';
import { clearHostSession, loadHostSession, saveHostSession } from '@/lib/storage';

function HostDashboardContent() {
  const searchParams = useSearchParams();
  const socketRef = useRef<ReturnType<typeof createArcadeSocket> | null>(null);

  const [roomCode, setRoomCode] = useState('');
  const [hostToken, setHostToken] = useState('');
  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [connected, setConnected] = useState(false);

  const [reconnectCode, setReconnectCode] = useState('');
  const [reconnectToken, setReconnectToken] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Lobby participant editing
  const [newPlayerName, setNewPlayerName] = useState('');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingPlayerName, setEditingPlayerName] = useState('');
  const [showUnclaimedPresets, setShowUnclaimedPresets] = useState(false);

  // Question manager
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<QuestionCategory | 'ALL'>('ALL');
  const [questionSearch, setQuestionSearch] = useState('');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionCategory, setNewQuestionCategory] = useState<QuestionCategory>('RECEH');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editingQuestionText, setEditingQuestionText] = useState('');

  const loadQuestions = useCallback(async (code: string) => {
    try {
      const res = await listQuestionsApi(code);
      setQuestions(res.questions);
    } catch {
      // Ignore transient question load errors
    }
  }, []);

  // Restore saved host session on mount
  useEffect(() => {
    const saved = loadHostSession();
    const urlCode = searchParams.get('code')?.toUpperCase();
    if (saved && (!urlCode || saved.roomCode === urlCode)) {
      setRoomCode(saved.roomCode);
      setHostToken(saved.hostToken);
      setReconnectCode(saved.roomCode);
      setReconnectToken(saved.hostToken);
    } else if (urlCode) {
      setReconnectCode(urlCode);
    }
  }, [searchParams]);

  // Socket connection for authenticated host
  useEffect(() => {
    if (!roomCode || !hostToken) return;

    const socket = createArcadeSocket();
    socketRef.current = socket;

    const joinHost = async () => {
      const res = await emitWithAck<{ state: RoomStateDTO }>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'host',
        roomCode,
        hostToken,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Token host tidak valid untuk room ini');
        return;
      }
      setError(null);
      setState(res.data.state);
      void loadQuestions(roomCode);
    };

    socket.on('connect', () => {
      setConnected(true);
      void joinHost();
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
      socketRef.current = null;
    };
  }, [roomCode, hostToken, loadQuestions]);

  const handleCreateRoom = async (gameType: GameType = 'SI_PALING') => {
    setAuthLoading(true);
    setError(null);
    try {
      const created = await createRoomApi(gameType);
      saveHostSession({ roomCode: created.code, hostToken: created.hostToken });
      setRoomCode(created.code);
      setHostToken(created.hostToken);
      setState(created.state);
      await loadQuestions(created.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleReconnectHost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = reconnectCode.trim().toUpperCase();
    const cleanToken = reconnectToken.trim();
    if (!cleanCode || !cleanToken) return;

    setAuthLoading(true);
    setError(null);
    try {
      const verified = await verifyHostApi(cleanCode, cleanToken);
      saveHostSession({ roomCode: cleanCode, hostToken: cleanToken });
      setRoomCode(cleanCode);
      setHostToken(cleanToken);
      setState(verified.state);
      await loadQuestions(cleanCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal verifikasi token host');
    } finally {
      setAuthLoading(false);
    }
  };

  const runHostSocketAction = async (event: string, payload?: unknown) => {
    const socket = socketRef.current;
    if (!socket) return;
    setActionLoading(true);
    setError(null);
    const res = await emitWithAck<RoomStateDTO>(socket, event, payload);
    setActionLoading(false);
    if (!res.ok) {
      setError(res.error ?? 'Aksi host gagal dijalankan');
    }
  };

  const filteredQuestions = useMemo(() => {
    const q = questionSearch.trim().toLowerCase();
    return questions.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [questions, categoryFilter, questionSearch]);

  const handleCopyToken = async () => {
    if (!hostToken || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(hostToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (!roomCode || !hostToken || !state) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-10">
        <div className="pixel-card space-y-6 rounded-3xl p-6 sm:p-8">
          <div>
            <Link href="/" className="text-xs font-semibold text-arcade-purple hover:text-white">
              Kembali ke Beranda
            </Link>
            <h1 className="mt-2 font-arcade text-xl text-arcade-yellow">HOST DASHBOARD</h1>
            <p className="mt-2 text-sm text-white/75">
              Buat room baru untuk malam tahun baru, atau masuk kembali menggunakan kode room dan
              token host.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/60 bg-rose-500/15 p-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleCreateRoom('SI_PALING')}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3.5 text-sm font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {authLoading ? 'Membuat...' : 'ROOM SI PALING'}
            </button>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleCreateRoom('GAME_ANJING')}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-400 bg-red-600 py-3.5 text-sm font-extrabold text-white shadow-danger-red hover:bg-red-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {authLoading ? 'Membuat...' : 'ROOM GAME ANJING'}
            </button>
          </div>

          <form
            onSubmit={handleReconnectHost}
            className="space-y-3 border-t border-arcade-purple/30 pt-5"
          >
            <div className="text-xs font-bold uppercase tracking-wider text-arcade-blue">
              Masuk Kembali Sebagai Host
            </div>
            <input
              type="text"
              value={reconnectCode}
              onChange={(e) => setReconnectCode(e.target.value.toUpperCase())}
              placeholder="Kode Room (misal: AB12CD)"
              className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg px-4 py-2.5 text-sm uppercase text-white focus:border-arcade-blue focus:outline-none"
            />
            <input
              type="password"
              value={reconnectToken}
              onChange={(e) => setReconnectToken(e.target.value)}
              placeholder="Host Token"
              className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg px-4 py-2.5 text-sm text-white focus:border-arcade-blue focus:outline-none"
            />
            <button
              type="submit"
              disabled={authLoading || !reconnectCode.trim() || !reconnectToken.trim()}
              className="pixel-btn w-full rounded-xl border border-arcade-purple bg-arcade-purple/25 py-2.5 text-sm font-bold text-white hover:bg-arcade-purple/40 disabled:opacity-45"
            >
              Verifikasi & Masuk Dashboard
            </button>
          </form>
        </div>
      </main>
    );
  }

  const activeRound = state.activeRound;
  const isDanger = state.gameType === 'GAME_ANJING';
  const isVoting = activeRound?.status === 'VOTING';
  const isClosed = activeRound?.status === 'CLOSED';
  const isRevealed = activeRound?.status === 'REVEALED';

  return (
    <div className={isDanger ? 'danger-grid-bg min-h-screen' : 'min-h-screen'}>
    <main className="mx-auto max-w-7xl px-4 py-6">
      <header className={`${isDanger ? 'danger-card' : 'pixel-card'} mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`font-arcade text-base ${isDanger ? 'text-red-400' : 'text-arcade-yellow'}`}>
            HOST
          </span>
          <span className={`rounded-lg border px-3 py-1 font-arcade text-sm ${isDanger ? 'border-red-500/60 bg-danger-bg text-red-400' : 'border-arcade-yellow/50 bg-arcade-bg text-arcade-yellow'}`}>
            {state.code}
          </span>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${isDanger ? 'bg-danger-bg text-orange-300' : 'bg-arcade-bg text-arcade-blue'}`}>
            {isDanger ? 'GAME ANJING' : 'SI PALING'} | {state.status}
          </span>
          <BgmControl defaultEnabled={false} />
          <ConnectionBadge connected={connected} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyToken}
            className="pixel-btn inline-flex items-center gap-1.5 rounded-xl border border-arcade-purple/40 bg-arcade-bg px-3 py-2 text-xs font-semibold text-white hover:border-arcade-blue"
          >
            {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedToken ? 'Token Disalin' : 'Salin Host Token'}
          </button>

          <Link
            href={`/display?code=${encodeURIComponent(state.code)}`}
            target="_blank"
            className="pixel-btn inline-flex items-center gap-1.5 rounded-xl border border-arcade-blue bg-arcade-blue/20 px-3 py-2 text-xs font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Layar Proyektor
          </Link>

          <button
            type="button"
            onClick={() => {
              clearHostSession();
              setRoomCode('');
              setHostToken('');
              setState(null);
            }}
            className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            Keluar Host
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-400/60 bg-rose-500/15 p-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        {/* Left Column: Controls, QR, Active Round */}
        <div className="space-y-6">
          <div className="pixel-card space-y-4 rounded-3xl p-5">
            <h2 className="font-arcade text-sm text-arcade-yellow">KONTROL GAME</h2>

            {state.status === 'LOBBY' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      void runHostSocketAction(SOCKET_EVENTS.GAME_SET_MODE, {
                        gameType: 'SI_PALING',
                      })
                    }
                    className={`rounded-xl border py-2 text-xs font-extrabold ${
                      state.gameType === 'SI_PALING'
                        ? 'border-arcade-yellow bg-arcade-yellow/20 text-arcade-yellow'
                        : 'border-white/15 bg-arcade-bg text-white/60 hover:text-white'
                    }`}
                  >
                    Mode: SI PALING
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      void runHostSocketAction(SOCKET_EVENTS.GAME_SET_MODE, {
                        gameType: 'GAME_ANJING',
                      })
                    }
                    className={`rounded-xl border py-2 text-xs font-extrabold ${
                      state.gameType === 'GAME_ANJING'
                        ? 'border-red-400 bg-red-600/30 text-red-300 shadow-danger-red'
                        : 'border-white/15 bg-arcade-bg text-white/60 hover:text-white'
                    }`}
                  >
                    Mode: GAME ANJING
                  </button>
                </div>

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void runHostSocketAction(SOCKET_EVENTS.GAME_START)}
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-emerald-400 bg-emerald-400 py-3.5 text-base font-extrabold text-arcade-bg hover:bg-emerald-300"
                >
                  <Play className="h-5 w-5" />
                  MULAI GAME SEKARANG
                </button>
              </div>
            )}

            {state.status === 'IN_PROGRESS' && state.gameType === 'SI_PALING' && (
              <div className="space-y-3">
                {activeRound && (
                  <div className="rounded-2xl border border-arcade-purple/40 bg-arcade-bg/85 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-arcade-blue">
                      <span>RONDE {activeRound.roundNumber}</span>
                      <span>STATUS: {activeRound.status}</span>
                    </div>
                    <div className="text-sm font-bold text-white">{activeRound.questionText}</div>
                    {isVoting && (
                      <CountdownTimer
                        endsAt={activeRound.endsAt}
                        serverNow={state.serverNow}
                        durationSeconds={activeRound.durationSeconds}
                        size="sm"
                      />
                    )}
                    <div className="text-xs font-semibold text-arcade-yellow">
                      Suara masuk: {activeRound.votedCount} / {activeRound.totalPlayers}
                    </div>
                    {isRevealed && activeRound.result && (
                      <div className="rounded-xl border border-arcade-yellow/50 bg-arcade-surface p-2.5 text-xs">
                        Pemenang:{' '}
                        <span className="font-bold text-arcade-yellow">
                          {activeRound.result.winners.map((w) => w.name).join(' & ') || 'Tidak ada vote'}
                        </span>{' '}
                        ({activeRound.result.winnerVoteCount} suara)
                      </div>
                    )}
                  </div>
                )}

                {!isVoting && !isClosed && (
                  <>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() =>
                        void runHostSocketAction(
                          SOCKET_EVENTS.GAME_ROUND_START,
                          selectedQuestionId
                            ? { questionId: selectedQuestionId }
                            : categoryFilter !== 'ALL'
                            ? { category: categoryFilter }
                            : {}
                        )
                      }
                      className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3 text-sm font-extrabold text-arcade-bg shadow-neon-yellow hover:bg-amber-300"
                    >
                      <Play className="h-4 w-4" />
                      {selectedQuestionId
                        ? 'MULAI RONDE (PERTANYAAN DIPILIH)'
                        : 'MULAI RONDE ACAK (20s)'}
                    </button>

                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        setSelectedQuestionId(null);
                        void runHostSocketAction(
                          SOCKET_EVENTS.HOST_NEXT_ROUND,
                          categoryFilter !== 'ALL' ? { category: categoryFilter } : {}
                        );
                      }}
                      className="pixel-btn flex w-full items-center justify-center gap-2 rounded-xl border border-arcade-blue bg-arcade-blue/20 py-2.5 text-xs font-bold text-arcade-blue hover:bg-arcade-blue hover:text-arcade-bg"
                    >
                      <Shuffle className="h-4 w-4" />
                      ACAK & LANGSUNG MULAI RONDE BARU
                    </button>
                  </>
                )}

                {isVoting && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void runHostSocketAction(SOCKET_EVENTS.HOST_END_VOTING)}
                      className="pixel-btn flex items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-400/20 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-arcade-bg"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Akhiri Voting
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void runHostSocketAction(SOCKET_EVENTS.HOST_SKIP_QUESTION)}
                      className="pixel-btn flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Skip Soal
                    </button>
                  </div>
                )}

                {isClosed && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      void runHostSocketAction(SOCKET_EVENTS.RESULT_REVEAL, {
                        roundId: activeRound?.id,
                      })
                    }
                    className="pixel-btn flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-arcade-yellow bg-arcade-yellow py-3 text-sm font-extrabold text-arcade-bg"
                  >
                    <Trophy className="h-4 w-4" />
                    REVEAL PEMENANG SEKARANG
                  </button>
                )}

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    if (window.confirm('Akhiri game sekarang dan tampilkan SI PALING AWARDS 2027?')) {
                      void runHostSocketAction(SOCKET_EVENTS.GAME_FINISH);
                    }
                  }}
                  className="pixel-btn flex w-full items-center justify-center gap-2 rounded-xl border border-arcade-purple bg-arcade-purple/20 py-2.5 text-xs font-bold text-white hover:bg-arcade-purple/40"
                >
                  <Trophy className="h-4 w-4 text-arcade-yellow" />
                  AKHIRI GAME & TAMPILKAN AWARDS
                </button>
              </div>
            )}

            {state.status === 'FINISHED' && (
              <div className="rounded-2xl border border-arcade-yellow/50 bg-arcade-bg/85 p-4 text-center text-sm">
                <div className="font-arcade text-sm text-arcade-yellow">GAME SELESAI!</div>
                <p className="mt-1 text-xs text-white/75">
                  Si Paling Awards 2027 sedang ditampilkan di layar utama dan HP pemain.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={actionLoading}
              onClick={() => {
                if (window.confirm('Reset game kembali ke Lobby? Skor sesi saat ini akan diarsipkan.')) {
                  void runHostSocketAction(SOCKET_EVENTS.HOST_RESET_GAME);
                }
              }}
              className="pixel-btn flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-arcade-bg py-2 text-xs font-semibold text-white/75 hover:border-rose-400 hover:text-rose-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Game ke Lobby
            </button>
          </div>

          <QRCodeCard roomCode={state.code} size={180} />
        </div>

        {/* Right Column: Game Anjing / Questions Manager & Participant Manager */}
        <div className="space-y-6">
          {state.gameType === 'GAME_ANJING' && state.status === 'IN_PROGRESS' && state.anjing && (
            <AnjingHostPanel
              state={state}
              anjing={state.anjing}
              actionLoading={actionLoading}
              onRunSocketAction={runHostSocketAction}
            />
          )}

          {/* Question Manager (SI PALING) */}
          {state.gameType !== 'GAME_ANJING' && (
          <section className="pixel-card space-y-4 rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-arcade text-sm text-arcade-yellow">
                BANK PERTANYAAN ({filteredQuestions.length})
              </h2>
              {selectedQuestionId && (
                <button
                  type="button"
                  onClick={() => setSelectedQuestionId(null)}
                  className="text-xs font-semibold text-arcade-blue underline"
                >
                  Hapus Pilihan Manual
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  categoryFilter === 'ALL'
                    ? 'bg-arcade-yellow text-arcade-bg'
                    : 'bg-arcade-bg text-white/70 hover:text-white'
                }`}
              >
                Semua
              </button>
              {QUESTION_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    cat.key === 'KULI'
                      ? categoryFilter === cat.key
                        ? 'bg-rose-500 text-white'
                        : 'border border-rose-400/60 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                      : categoryFilter === cat.key
                      ? 'bg-arcade-yellow text-arcade-bg'
                      : 'bg-arcade-bg text-white/70 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={questionSearch}
              onChange={(e) => setQuestionSearch(e.target.value)}
              placeholder="Cari pertanyaan..."
              className="w-full rounded-xl border border-arcade-purple/40 bg-arcade-bg px-3.5 py-2 text-sm text-white placeholder:text-white/40 focus:border-arcade-blue focus:outline-none"
            />

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newQuestionText.trim()) return;
                try {
                  await createQuestionApi(state.code, hostToken, newQuestionText, newQuestionCategory);
                  setNewQuestionText('');
                  await loadQuestions(state.code);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Gagal menambah pertanyaan');
                }
              }}
              className="flex flex-col gap-2 rounded-2xl border border-arcade-purple/30 bg-arcade-bg/70 p-3 sm:flex-row"
            >
              <input
                type="text"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
                placeholder="Tambah pertanyaan baru (misal: Siapa yang paling...)"
                className="flex-1 rounded-xl border border-arcade-purple/30 bg-arcade-bg px-3 py-2 text-sm text-white focus:border-arcade-blue focus:outline-none"
              />
              <select
                value={newQuestionCategory}
                onChange={(e) => setNewQuestionCategory(e.target.value as QuestionCategory)}
                className="rounded-xl border border-arcade-purple/30 bg-arcade-bg px-3 py-2 text-sm text-white focus:outline-none"
              >
                {QUESTION_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="pixel-btn inline-flex items-center justify-center gap-1 rounded-xl bg-arcade-blue px-4 py-2 text-xs font-extrabold text-arcade-bg"
              >
                <Plus className="h-4 w-4" />
                Tambah
              </button>
            </form>

            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredQuestions.map((q) => {
                const isSelected = selectedQuestionId === q.id;
                const isEditing = editingQuestionId === q.id;

                return (
                  <div
                    key={q.id}
                    className={`flex flex-col justify-between gap-2 rounded-xl border p-3 sm:flex-row sm:items-center ${
                      isSelected
                        ? 'border-arcade-yellow bg-arcade-yellow/15'
                        : 'border-arcade-purple/30 bg-arcade-bg/80'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-1 gap-2">
                        <input
                          type="text"
                          value={editingQuestionText}
                          onChange={(e) => setEditingQuestionText(e.target.value)}
                          className="flex-1 rounded-lg border border-arcade-blue bg-arcade-bg px-2.5 py-1 text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateQuestionApi(q.id, state.code, hostToken, {
                                text: editingQuestionText,
                              });
                              setEditingQuestionId(null);
                              await loadQuestions(state.code);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Gagal edit pertanyaan');
                            }
                          }}
                          className="rounded-lg bg-emerald-400 px-3 py-1 text-xs font-bold text-arcade-bg"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingQuestionId(null)}
                          className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedQuestionId(isSelected ? null : q.id)
                          }
                          className="flex-1 text-left"
                        >
                          <span className="mr-2 inline-block rounded bg-arcade-surface px-2 py-0.5 text-[10px] font-bold uppercase text-arcade-blue">
                            {CATEGORY_LABEL_MAP[q.category] ?? q.category}
                          </span>
                          <span className="text-sm font-medium text-white">{q.text}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuestionId(q.id);
                              setEditingQuestionText(q.text);
                            }}
                            title="Edit pertanyaan"
                            className="rounded-lg border border-white/15 p-1.5 text-white/70 hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteQuestionApi(q.id, state.code, hostToken);
                                if (selectedQuestionId === q.id) setSelectedQuestionId(null);
                                await loadQuestions(state.code);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Gagal hapus pertanyaan');
                              }
                            }}
                            title="Hapus pertanyaan"
                            className="rounded-lg border border-rose-400/30 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          )}

          {/* Participant Status & Pre-game Editor */}
          <section className="pixel-card space-y-4 rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-arcade text-sm text-arcade-yellow">
                PESERTA JOIN ({state.connectedCount} Online | {state.claimedCount} Join)
              </h2>
            </div>

            {state.status === 'LOBBY' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newPlayerName.trim()) return;
                  try {
                    await addPlayerApi(state.code, hostToken, newPlayerName);
                    setNewPlayerName('');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Gagal menambah peserta');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="Tambah peserta baru sebelum game dimulai..."
                  className="flex-1 rounded-xl border border-arcade-purple/40 bg-arcade-bg px-3.5 py-2 text-sm text-white focus:border-arcade-blue focus:outline-none"
                />
                <button
                  type="submit"
                  className="pixel-btn inline-flex items-center gap-1 rounded-xl bg-arcade-purple px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Tambah
                </button>
              </form>
            )}

            {(() => {
              const joinedPlayers = state.players.filter((p) => p.isClaimed);
              const unclaimedPlayers = state.players.filter((p) => !p.isClaimed);
              const renderPlayerCard = (p: (typeof state.players)[number]) => {
                const isEditing = editingPlayerId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${
                      p.isConnected
                        ? 'border-emerald-400/50 bg-emerald-500/10'
                        : p.isClaimed
                        ? 'border-amber-400/40 bg-amber-500/10'
                        : 'border-white/10 bg-arcade-bg/75'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-1 gap-1">
                        <input
                          type="text"
                          value={editingPlayerName}
                          onChange={(e) => setEditingPlayerName(e.target.value)}
                          className="w-full rounded border border-arcade-blue bg-arcade-bg px-2 py-0.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await renamePlayerApi(state.code, hostToken, p.id, editingPlayerName);
                              setEditingPlayerId(null);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Gagal ubah nama');
                            }
                          }}
                          className="rounded bg-emerald-400 px-2 text-xs font-bold text-arcade-bg"
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size="xs" decorative />
                          <div className="min-w-0">
                            <div className="truncate font-bold text-white">{p.name}</div>
                            <div className="text-[10px] text-white/60">
                              {p.isConnected ? 'Online' : p.isClaimed ? 'Terdaftar (Offline)' : 'Belum Join'}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {p.isClaimed && (
                            <button
                              type="button"
                              title="Reset sesi peserta (jika ganti HP)"
                              onClick={async () => {
                                try {
                                  await releasePlayerApi(state.code, hostToken, p.id);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Gagal reset sesi');
                                }
                              }}
                              className="rounded border border-amber-400/40 p-1 text-amber-300 hover:bg-amber-400/20"
                            >
                              <Unlock className="h-3 w-3" />
                            </button>
                          )}
                          {state.status === 'LOBBY' && (
                            <>
                              <button
                                type="button"
                                title="Ubah nama"
                                onClick={() => {
                                  setEditingPlayerId(p.id);
                                  setEditingPlayerName(p.name);
                                }}
                                className="rounded border border-white/15 p-1 text-white/70 hover:text-white"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Hapus peserta"
                                onClick={async () => {
                                  try {
                                    await removePlayerApi(state.code, hostToken, p.id);
                                  } catch (err) {
                                    setError(err instanceof Error ? err.message : 'Gagal hapus peserta');
                                  }
                                }}
                                className="rounded border border-rose-400/30 p-1 text-rose-300 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              };

              return (
                <>
                  {joinedPlayers.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-arcade-bg/60 py-6 text-center text-sm text-white/65">
                      Belum ada peserta yang join ke room ini.
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {joinedPlayers.map(renderPlayerCard)}
                    </div>
                  )}

                  {unclaimedPlayers.length > 0 && (
                    <div className="border-t border-arcade-purple/25 pt-3">
                      <button
                        type="button"
                        onClick={() => setShowUnclaimedPresets((prev) => !prev)}
                        className="text-xs font-bold text-arcade-purple hover:text-white"
                      >
                        {showUnclaimedPresets
                          ? `Sembunyikan Daftar Nama Bawaan (${unclaimedPlayers.length})`
                          : `Daftar Nama Bawaan Belum Join (${unclaimedPlayers.length})`}
                      </button>
                      {showUnclaimedPresets && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                          {unclaimedPlayers.map(renderPlayerCard)}
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </section>
        </div>
      </div>
    </main>
    </div>
  );
}

export default function HostPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-arcade-purple">
          Memuat dashboard host...
        </div>
      }
    >
      <HostDashboardContent />
    </Suspense>
  );
}
