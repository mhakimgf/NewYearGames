import { Prisma } from '@prisma/client';
import type { Server } from 'socket.io';
import {
  SOCKET_EVENTS,
  type QuestionCategory,
  type RoomStateDTO,
  type RoundResultDTO,
  type VotingProgressDTO,
} from '@sipaling/shared';
import { prisma } from '../db';
import { env } from '../env';
import { buildRoundResult } from '../games/siPaling';
import { computeFinalAwards, type SessionRoundRecord } from '../scoring/awardsEngine';
import { pickRandomUnusedQuestion } from '../services/questionService';
import { buildPlayerAvatarUrl, getRoomState } from '../services/roomService';
import { TimerManager } from './timerManager';

export class GameEngine {
  private locks = new Map<string, Promise<unknown>>();
  private timers = new TimerManager();
  private io: Server | null = null;

  attachIO(io: Server): void {
    this.io = io;
  }

  private runLocked<T>(roomCode: string, task: () => Promise<T>): Promise<T> {
    const code = roomCode.trim().toUpperCase();
    const prev = this.locks.get(code) ?? Promise.resolve();
    const next = prev.then(task, task);
    const tail = next.then(
      () => undefined,
      () => undefined
    );
    this.locks.set(code, tail);
    tail.finally(() => {
      if (this.locks.get(code) === tail) {
        this.locks.delete(code);
      }
    });
    return next;
  }

  async broadcastRoomState(roomCode: string): Promise<RoomStateDTO> {
    const code = roomCode.trim().toUpperCase();
    const state = await getRoomState(code);
    this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
    return state;
  }

  async startGame(roomCode: string): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const room = await prisma.room.findUnique({
        where: { code },
        include: {
          sessions: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (!room) throw new Error('Room tidak ditemukan');
      if (room.status === 'FINISHED') {
        throw new Error('Game sudah selesai. Reset game terlebih dahulu.');
      }

      if (room.status === 'LOBBY') {
        await prisma.room.update({
          where: { id: room.id },
          data: { status: 'IN_PROGRESS' },
        });
      }

      if (room.sessions.length === 0) {
        await prisma.gameSession.create({
          data: {
            roomId: room.id,
            status: 'ACTIVE',
            currentRoundNumber: 0,
          },
        });
      }

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.GAME_START, state);
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      return state;
    });
  }

  async startRound(
    roomCode: string,
    options: {
      questionId?: string;
      category?: QuestionCategory;
      durationSeconds?: number;
    } = {}
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const room = await prisma.room.findUnique({
        where: { code },
        include: {
          sessions: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              rounds: {
                where: { status: { in: ['VOTING', 'PENDING'] } },
              },
            },
          },
        },
      });
      if (!room) throw new Error('Room tidak ditemukan');

      if (room.status === 'LOBBY') {
        await prisma.room.update({
          where: { id: room.id },
          data: { status: 'IN_PROGRESS' },
        });
      } else if (room.status === 'FINISHED') {
        throw new Error('Game sudah selesai. Reset game untuk bermain lagi.');
      }

      let session = room.sessions[0];
      if (!session) {
        session = await prisma.gameSession.create({
          data: { roomId: room.id, status: 'ACTIVE', currentRoundNumber: 0 },
          include: { rounds: true },
        });
      }

      const openRound = session.rounds.find((r) => r.status === 'VOTING');
      if (openRound) {
        throw new Error('Masih ada ronde voting yang sedang berlangsung');
      }

      this.timers.clearRoomTimers(code);

      let question = null;
      if (options.questionId) {
        question = await prisma.question.findFirst({
          where: {
            id: options.questionId,
            isActive: true,
            OR: [{ isDefault: true }, { roomId: room.id }],
          },
        });
        if (!question) throw new Error('Pertanyaan tidak ditemukan atau tidak aktif');
      } else {
        question = await pickRandomUnusedQuestion(room.id, session.id, options.category);
      }

      const durationSeconds = options.durationSeconds ?? env.votingDurationSeconds;
      const nextRoundNumber = session.currentRoundNumber + 1;
      const startedAt = new Date();
      const endsAt = new Date(startedAt.getTime() + durationSeconds * 1000);

      const createdRound = await prisma.$transaction(async (tx) => {
        await tx.gameSession.update({
          where: { id: session.id },
          data: { currentRoundNumber: nextRoundNumber },
        });

        return tx.votingRound.create({
          data: {
            sessionId: session.id,
            questionId: question.id,
            roundNumber: nextRoundNumber,
            status: 'VOTING',
            durationSeconds,
            startedAt,
            endsAt,
          },
        });
      });

      this.timers.scheduleVotingClose(code, durationSeconds * 1000, async () => {
        await this.closeVoting(code, createdRound.id);
      });

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.GAME_QUESTION_UPDATE, state.activeRound);
      this.io?.to(code).emit(SOCKET_EVENTS.GAME_ROUND_START, state);
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      return state;
    });
  }

  async submitVote(
    roomCode: string,
    voterPlayerId: string,
    roundId: string,
    targetPlayerId: string
  ): Promise<VotingProgressDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.votingRound.findUnique({
        where: { id: roundId },
        include: {
          session: {
            include: {
              room: {
                include: {
                  players: true,
                },
              },
            },
          },
        },
      });

      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde voting tidak ditemukan');
      }

      if (round.status !== 'VOTING') {
        throw new Error('Voting untuk ronde ini sudah ditutup');
      }

      if (round.endsAt && Date.now() > round.endsAt.getTime() + 500) {
        throw new Error('Waktu voting sudah habis');
      }

      const players = round.session.room.players;
      const voterExists = players.some((p) => p.id === voterPlayerId);
      const targetExists = players.some((p) => p.id === targetPlayerId);
      if (!voterExists || !targetExists) {
        throw new Error('Peserta tidak valid di room ini');
      }

      try {
        await prisma.vote.create({
          data: {
            roundId: round.id,
            voterPlayerId,
            targetPlayerId,
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new Error('Kamu sudah mengirim vote di ronde ini');
        }
        throw err;
      }

      const votedCount = await prisma.vote.count({ where: { roundId: round.id } });
      const connectedCount = players.filter((p) => p.isConnected).length;
      const joinedCount = players.filter((p) => p.isClaimed).length;
      const progress: VotingProgressDTO = {
        roundId: round.id,
        votedCount,
        connectedCount,
        totalPlayers: joinedCount > 0 ? joinedCount : players.length,
      };

      this.io?.to(code).emit(SOCKET_EVENTS.VOTE_PROGRESS, progress);
      return progress;
    });
  }

  async closeVoting(roomCode: string, roundId?: string): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      this.timers.clearVotingTimer(code);

      const round = roundId
        ? await prisma.votingRound.findUnique({
            where: { id: roundId },
            include: {
              question: true,
              votes: { select: { targetPlayerId: true } },
              session: {
                include: {
                  room: { include: { players: { orderBy: { sortOrder: 'asc' } } } },
                },
              },
            },
          })
        : await prisma.votingRound.findFirst({
            where: {
              status: 'VOTING',
              session: { status: 'ACTIVE', room: { code } },
            },
            orderBy: { roundNumber: 'desc' },
            include: {
              question: true,
              votes: { select: { targetPlayerId: true } },
              session: {
                include: {
                  room: { include: { players: { orderBy: { sortOrder: 'asc' } } } },
                },
              },
            },
          });

      if (!round || round.session.room.code !== code) {
        return getRoomState(code);
      }

      if (round.status !== 'VOTING') {
        return getRoomState(code);
      }

      const players = round.session.room.players.map((p) => ({
        id: p.id,
        name: p.name,
        sortOrder: p.sortOrder,
        isClaimed: p.isClaimed,
        isConnected: p.isConnected,
        avatarUrl: buildPlayerAvatarUrl(code, p.id, Boolean(p.avatarData), p.avatarUpdatedAt),
      }));

      const result = buildRoundResult({
        roundId: round.id,
        roundNumber: round.roundNumber,
        questionText: round.question.text,
        questionCategory: round.question.category as QuestionCategory,
        players,
        votes: round.votes,
      });

      await prisma.votingRound.update({
        where: { id: round.id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          totalVotes: result.totalVotes,
          winnerVoteCount: result.winnerVoteCount,
          winnerPlayerIds: result.winners.map((w) => w.playerId),
        },
      });

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.VOTE_CLOSED, {
        roundId: round.id,
        roundNumber: round.roundNumber,
        totalVotes: result.totalVotes,
      });
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);

      this.timers.scheduleAutoReveal(code, env.autoRevealDelayMs, async () => {
        await this.revealResult(code, round.id);
      });

      return state;
    });
  }

  async revealResult(roomCode: string, roundId?: string): Promise<RoundResultDTO | null> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      this.timers.clearRevealTimer(code);

      const round = roundId
        ? await prisma.votingRound.findUnique({
            where: { id: roundId },
            include: {
              question: true,
              votes: { select: { targetPlayerId: true } },
              session: {
                include: {
                  room: { include: { players: { orderBy: { sortOrder: 'asc' } } } },
                },
              },
            },
          })
        : await prisma.votingRound.findFirst({
            where: {
              status: { in: ['CLOSED', 'VOTING'] },
              session: { status: 'ACTIVE', room: { code } },
            },
            orderBy: { roundNumber: 'desc' },
            include: {
              question: true,
              votes: { select: { targetPlayerId: true } },
              session: {
                include: {
                  room: { include: { players: { orderBy: { sortOrder: 'asc' } } } },
                },
              },
            },
          });

      if (!round || round.session.room.code !== code) {
        return null;
      }

      if (round.status === 'VOTING') {
        this.timers.clearVotingTimer(code);
      }

      if (round.status === 'REVEALED') {
        const state = await getRoomState(code);
        return state.activeRound?.result ?? null;
      }

      if (round.status !== 'CLOSED' && round.status !== 'VOTING') {
        return null;
      }

      const players = round.session.room.players.map((p) => ({
        id: p.id,
        name: p.name,
        sortOrder: p.sortOrder,
        isClaimed: p.isClaimed,
        isConnected: p.isConnected,
        avatarUrl: buildPlayerAvatarUrl(code, p.id, Boolean(p.avatarData), p.avatarUpdatedAt),
      }));

      const result = buildRoundResult({
        roundId: round.id,
        roundNumber: round.roundNumber,
        questionText: round.question.text,
        questionCategory: round.question.category as QuestionCategory,
        players,
        votes: round.votes,
      });

      await prisma.votingRound.update({
        where: { id: round.id },
        data: {
          status: 'REVEALED',
          closedAt: round.closedAt ?? new Date(),
          revealedAt: new Date(),
          totalVotes: result.totalVotes,
          winnerVoteCount: result.winnerVoteCount,
          winnerPlayerIds: result.winners.map((w) => w.playerId),
        },
      });

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.RESULT_UPDATE, result);
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      return result;
    });
  }

  async skipQuestion(roomCode: string): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      this.timers.clearRoomTimers(code);

      const round = await prisma.votingRound.findFirst({
        where: {
          status: { in: ['PENDING', 'VOTING', 'CLOSED'] },
          session: { status: 'ACTIVE', room: { code } },
        },
        orderBy: { roundNumber: 'desc' },
      });

      if (round) {
        await prisma.votingRound.update({
          where: { id: round.id },
          data: { status: 'SKIPPED' },
        });
      }

      return this.broadcastRoomState(code);
    });
  }

  async nextRound(
    roomCode: string,
    options?: { questionId?: string; category?: QuestionCategory; durationSeconds?: number }
  ): Promise<RoomStateDTO> {
    if (options?.questionId || options?.category || options?.durationSeconds) {
      return this.startRound(roomCode, options);
    }
    return this.startRound(roomCode, {});
  }

  async finishGame(roomCode: string): Promise<RoomStateDTO> {
    const code = roomCode.trim().toUpperCase();
    // Close any open voting round before finalizing awards
    await this.closeVoting(code);

    return this.runLocked(code, async () => {
      this.timers.clearRoomTimers(code);

      const room = await prisma.room.findUnique({
        where: { code },
        include: {
          players: { orderBy: { sortOrder: 'asc' } },
          sessions: {
            where: { status: { in: ['ACTIVE', 'FINISHED'] } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              rounds: {
                include: {
                  question: true,
                  votes: { select: { voterPlayerId: true, targetPlayerId: true } },
                },
              },
            },
          },
        },
      });
      if (!room) throw new Error('Room tidak ditemukan');
      const session = room.sessions[0];
      if (!session) throw new Error('Sesi game tidak ditemukan');

      // Ensure any closed-but-unrevealed round becomes revealed so its winners count toward awards
      for (const r of session.rounds) {
        if (r.status === 'CLOSED') {
          await prisma.votingRound.update({
            where: { id: r.id },
            data: { status: 'REVEALED', revealedAt: new Date() },
          });
          r.status = 'REVEALED';
        }
      }

      const players = room.players.map((p) => ({
        id: p.id,
        name: p.name,
        sortOrder: p.sortOrder,
        isClaimed: p.isClaimed,
        isConnected: p.isConnected,
        avatarUrl: buildPlayerAvatarUrl(code, p.id, Boolean(p.avatarData), p.avatarUpdatedAt),
      }));

      const roundRecords: SessionRoundRecord[] = session.rounds.map((r) => ({
        id: r.id,
        status: r.status,
        questionText: r.question.text,
        winnerPlayerIds: r.winnerPlayerIds,
        votes: r.votes,
      }));

      const awards = computeFinalAwards(players, roundRecords);

      await prisma.$transaction(async (tx) => {
        await tx.award.deleteMany({ where: { sessionId: session.id } });
        await tx.award.createMany({
          data: awards.map((a) => ({
            sessionId: session.id,
            code: a.code,
            title: a.title,
            description: a.description,
            winnerPlayerIds: a.winnerPlayerIds,
            winnerNames: a.winnerNames,
            metricValue: a.metricValue,
          })),
        });

        await tx.gameSession.update({
          where: { id: session.id },
          data: { status: 'FINISHED', finishedAt: new Date() },
        });

        await tx.room.update({
          where: { id: room.id },
          data: { status: 'FINISHED' },
        });
      });

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.GAME_FINISH, state);
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      return state;
    });
  }

  async resetGame(roomCode: string): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      this.timers.clearRoomTimers(code);

      const room = await prisma.room.findUnique({ where: { code } });
      if (!room) throw new Error('Room tidak ditemukan');

      await prisma.$transaction(async (tx) => {
        await tx.gameSession.updateMany({
          where: { roomId: room.id, status: { in: ['ACTIVE', 'FINISHED'] } },
          data: { status: 'RESET' },
        });

        await tx.gameSession.create({
          data: {
            roomId: room.id,
            status: 'ACTIVE',
            gameType: room.gameType,
            currentRoundNumber: 0,
          },
        });

        await tx.room.update({
          where: { id: room.id },
          data: { status: 'LOBBY' },
        });
      });

      const state = await getRoomState(code);
      this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      return state;
    });
  }

  async recoverActiveTimersOnBoot(): Promise<void> {
    const activeRounds = await prisma.votingRound.findMany({
      where: { status: 'VOTING' },
      include: {
        session: {
          include: { room: { select: { code: true } } },
        },
      },
    });

    const now = Date.now();
    for (const round of activeRounds) {
      const code = round.session.room.code;
      const endsAtMs = round.endsAt ? round.endsAt.getTime() : now;
      const remainingMs = endsAtMs - now;
      if (remainingMs <= 0) {
        await this.closeVoting(code, round.id);
      } else {
        this.timers.scheduleVotingClose(code, remainingMs, async () => {
          await this.closeVoting(code, round.id);
        });
      }
    }
  }
}

export const gameEngine = new GameEngine();
