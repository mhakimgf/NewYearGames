import { ANJING_SUIT_WINS_TO_VICTORY } from '@sipaling/config';
import type { Server } from 'socket.io';
import {
  SOCKET_EVENTS,
  type AnjingRoundPublicDTO,
  type AnjingStateDTO,
  type GameType,
  type PlayerPublic,
  type RoomStateDTO,
  type SuitChoice,
} from '@sipaling/shared';
import { prisma } from '../db';
import { computeAskerStats, resolveSuit } from '../games/gameAnjing';
import { buildPlayerAvatarUrl, getRoomState } from '../services/roomService';

export function buildAnjingState(
  players: PlayerPublic[],
  rounds: Array<{
    id: string;
    roundNumber: number;
    status: string;
    askerPlayerId: string;
    answererPlayerId: string | null;
    questionText: string | null;
    answerTargetPlayerId: string | null;
    challengerPlayerId: string | null;
    suitAttempt: number;
    challengerSuitWins: number;
    answererSuitWins: number;
    challengerSuitChoice: string | null;
    answererSuitChoice: string | null;
    lastChallengerChoice: string | null;
    lastAnswererChoice: string | null;
    lastSuitOutcome: string | null;
    questionRevealed: boolean;
    challenges: Array<{
      id: string;
      requesterPlayerId: string;
      status: string;
    }>;
  }>,
  viewerPlayerId?: string
): AnjingStateDTO {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const sortedDesc = [...rounds].sort((a, b) => b.roundNumber - a.roundNumber);
  const completedRoundsCount = sortedDesc.filter(
    (r) => r.status === 'ENDED_SECRET' || r.status === 'ENDED_REVEALED'
  ).length;

  const joinedPlayers = players.filter((p) => p.isClaimed);
  const { askerStats, leastAskerIds, minAskCount } = computeAskerStats(
    joinedPlayers.length > 0 ? joinedPlayers : players,
    sortedDesc
  );

  const latestActive = sortedDesc.find((r) => r.status !== 'SKIPPED') ?? null;

  let nextAskerPlayerId: string | null = null;
  let nextAskerName: string | null = null;
  if (latestActive?.answererPlayerId && playerMap.has(latestActive.answererPlayerId)) {
    nextAskerPlayerId = latestActive.answererPlayerId;
    nextAskerName = playerMap.get(latestActive.answererPlayerId)?.name ?? null;
  }

  let activeRound: AnjingRoundPublicDTO | null = null;
  if (latestActive) {
    const isRevealed = latestActive.status === 'ENDED_REVEALED';
    const isAskerOrAnswerer =
      Boolean(viewerPlayerId) &&
      (viewerPlayerId === latestActive.askerPlayerId ||
        viewerPlayerId === latestActive.answererPlayerId);

    let mySuitChoice: SuitChoice | null | undefined = undefined;
    if (viewerPlayerId) {
      if (viewerPlayerId === latestActive.challengerPlayerId) {
        mySuitChoice = (latestActive.challengerSuitChoice as SuitChoice | null) ?? null;
      } else if (viewerPlayerId === latestActive.answererPlayerId) {
        mySuitChoice = (latestActive.answererSuitChoice as SuitChoice | null) ?? null;
      }
    }

    activeRound = {
      id: latestActive.id,
      roundNumber: latestActive.roundNumber,
      status: latestActive.status as AnjingRoundPublicDTO['status'],
      askerPlayerId: latestActive.askerPlayerId,
      askerName: playerMap.get(latestActive.askerPlayerId)?.name ?? 'Pemain A',
      answererPlayerId: latestActive.answererPlayerId,
      answererName: latestActive.answererPlayerId
        ? playerMap.get(latestActive.answererPlayerId)?.name ?? null
        : null,
      answerTargetPlayerId: latestActive.answerTargetPlayerId,
      answerTargetPlayerName: latestActive.answerTargetPlayerId
        ? playerMap.get(latestActive.answerTargetPlayerId)?.name ?? null
        : null,
      challengerPlayerId: latestActive.challengerPlayerId,
      challengerName: latestActive.challengerPlayerId
        ? playerMap.get(latestActive.challengerPlayerId)?.name ?? null
        : null,
      suitAttempt: latestActive.suitAttempt,
      suitTargetWins: ANJING_SUIT_WINS_TO_VICTORY,
      challengerSuitWins: latestActive.challengerSuitWins,
      answererSuitWins: latestActive.answererSuitWins,
      challengerPicked: Boolean(latestActive.challengerSuitChoice),
      answererPicked: Boolean(latestActive.answererSuitChoice),
      lastChallengerChoice: (latestActive.lastChallengerChoice as SuitChoice | null) ?? null,
      lastAnswererChoice: (latestActive.lastAnswererChoice as SuitChoice | null) ?? null,
      lastSuitOutcome:
        (latestActive.lastSuitOutcome as AnjingRoundPublicDTO['lastSuitOutcome']) ?? null,
      questionRevealed: latestActive.questionRevealed,
      revealedQuestionText: isRevealed ? latestActive.questionText : null,
      ...(isAskerOrAnswerer ? { secretQuestionText: latestActive.questionText } : {}),
      ...(mySuitChoice !== undefined ? { mySuitChoice } : {}),
      challenges: latestActive.challenges.map((c) => ({
        id: c.id,
        requesterPlayerId: c.requesterPlayerId,
        requesterName: playerMap.get(c.requesterPlayerId)?.name ?? 'Pemain',
        status: c.status as 'PENDING' | 'APPROVED' | 'REJECTED',
      })),
    };
  }

  return {
    activeRound,
    completedRoundsCount,
    nextAskerPlayerId,
    nextAskerName,
    askerStats,
    leastAskerIds,
    minAskCount,
  };
}

export class AnjingEngine {
  private locks = new Map<string, Promise<unknown>>();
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

  private async emitPublicState(roomCode: string): Promise<RoomStateDTO> {
    const code = roomCode.trim().toUpperCase();
    const state = await getRoomState(code);
    this.io?.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
    return state;
  }

  private async sendSecretQuestionToParticipants(
    roomCode: string,
    roundId: string,
    askerPlayerId: string,
    answererPlayerId: string,
    questionText: string
  ): Promise<void> {
    if (!this.io) return;
    const code = roomCode.trim().toUpperCase();
    const sockets = await this.io.in(code).fetchSockets();
    for (const s of sockets) {
      const pid = s.data?.playerId as string | undefined;
      if (pid === askerPlayerId || pid === answererPlayerId) {
        s.emit(SOCKET_EVENTS.ANJING_SECRET_QUESTION, {
          roundId,
          secretQuestionText: questionText,
        });
      }
    }
  }

  async setGameMode(roomCode: string, gameType: GameType): Promise<RoomStateDTO> {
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
      if (room.status !== 'LOBBY') {
        throw new Error('Mode game hanya bisa diganti saat di Lobby');
      }

      await prisma.$transaction(async (tx) => {
        await tx.room.update({
          where: { id: room.id },
          data: { gameType },
        });
        if (room.sessions[0]) {
          await tx.gameSession.update({
            where: { id: room.sessions[0].id },
            data: { gameType },
          });
        }
      });

      return this.emitPublicState(code);
    });
  }

  async startRound(
    roomCode: string,
    options: { askerPlayerId?: string } = {}
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const room = await prisma.room.findUnique({
        where: { code },
        include: {
          players: { orderBy: { sortOrder: 'asc' } },
          sessions: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              anjingRounds: { orderBy: { roundNumber: 'desc' } },
            },
          },
        },
      });
      if (!room) throw new Error('Room tidak ditemukan');
      if (room.gameType !== 'GAME_ANJING') {
        throw new Error('Room ini tidak berada dalam mode Game Anjing');
      }
      if (room.status === 'FINISHED') {
        throw new Error('Game sudah selesai. Reset game terlebih dahulu.');
      }

      if (room.status === 'LOBBY') {
        await prisma.room.update({
          where: { id: room.id },
          data: { status: 'IN_PROGRESS' },
        });
      }

      let session = room.sessions[0];
      if (!session) {
        session = await prisma.gameSession.create({
          data: {
            roomId: room.id,
            status: 'ACTIVE',
            gameType: 'GAME_ANJING',
            currentRoundNumber: 0,
          },
          include: { anjingRounds: true },
        });
      }

      const activeUnfinished = session.anjingRounds.find((r) =>
        ['WRITING_QUESTION', 'WAITING_ANSWER', 'CHALLENGE_OPEN', 'SUIT_DUEL'].includes(r.status)
      );
      if (activeUnfinished) {
        throw new Error('Ronde Game Anjing sebelumnya masih berlangsung');
      }

      const players = room.players.map((p) => ({
        id: p.id,
        name: p.name,
        sortOrder: p.sortOrder,
        isClaimed: p.isClaimed,
        isConnected: p.isConnected,
        avatarUrl: buildPlayerAvatarUrl(room.code, p.id, Boolean(p.avatarData), p.avatarUpdatedAt),
      }));
      if (players.length < 2) {
        throw new Error('Minimal 2 peserta diperlukan untuk Game Anjing');
      }

      let askerId = options.askerPlayerId;
      if (askerId) {
        const exists = players.some((p) => p.id === askerId);
        if (!exists) throw new Error('Pemain pembuat pertanyaan tidak ditemukan');
      } else {
        const prevRound = session.anjingRounds.find((r) => r.status !== 'SKIPPED');
        if (prevRound?.answererPlayerId && players.some((p) => p.id === prevRound.answererPlayerId)) {
          askerId = prevRound.answererPlayerId;
        } else {
          const { leastAskerIds } = computeAskerStats(players, session.anjingRounds);
          const connectedLeast = players.filter(
            (p) => leastAskerIds.includes(p.id) && p.isConnected
          );
          const claimedLeast = players.filter(
            (p) => leastAskerIds.includes(p.id) && p.isClaimed
          );
          const pool =
            connectedLeast.length > 0
              ? connectedLeast
              : claimedLeast.length > 0
              ? claimedLeast
              : players.filter((p) => leastAskerIds.includes(p.id));
          const picked = pool[Math.floor(Math.random() * pool.length)] ?? players[0];
          askerId = picked.id;
        }
      }

      const nextRoundNumber = session.currentRoundNumber + 1;
      await prisma.$transaction(async (tx) => {
        await tx.gameSession.update({
          where: { id: session.id },
          data: { currentRoundNumber: nextRoundNumber },
        });
        await tx.anjingRound.create({
          data: {
            sessionId: session.id,
            roundNumber: nextRoundNumber,
            status: 'WRITING_QUESTION',
            askerPlayerId: askerId!,
          },
        });
      });

      return this.emitPublicState(code);
    });
  }

  async submitQuestion(
    roomCode: string,
    askerPlayerId: string,
    roundId: string,
    questionText: string,
    answererPlayerId: string
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findUnique({
        where: { id: roundId },
        include: {
          session: {
            include: {
              room: { include: { players: true } },
            },
          },
        },
      });
      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde tidak ditemukan');
      }
      if (round.status !== 'WRITING_QUESTION') {
        throw new Error('Ronde tidak sedang berada di fase pembuatan pertanyaan');
      }
      if (round.askerPlayerId !== askerPlayerId) {
        throw new Error('Hanya pembuat pertanyaan ronde ini yang dapat mengirim pertanyaan');
      }
      if (answererPlayerId === askerPlayerId) {
        throw new Error('Penjawab harus berbeda orang dari pembuat pertanyaan');
      }

      const answererExists = round.session.room.players.some((p) => p.id === answererPlayerId);
      if (!answererExists) {
        throw new Error('Pemain penjawab tidak ditemukan di room ini');
      }

      const cleanQuestion = questionText.trim();
      await prisma.anjingRound.update({
        where: { id: round.id },
        data: {
          questionText: cleanQuestion,
          answererPlayerId,
          status: 'WAITING_ANSWER',
        },
      });

      const publicState = await this.emitPublicState(code);
      await this.sendSecretQuestionToParticipants(
        code,
        round.id,
        askerPlayerId,
        answererPlayerId,
        cleanQuestion
      );
      return publicState;
    });
  }

  async submitAnswer(
    roomCode: string,
    answererPlayerId: string,
    roundId: string,
    targetPlayerId: string
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findUnique({
        where: { id: roundId },
        include: {
          session: {
            include: { room: { include: { players: true } } },
          },
        },
      });
      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde tidak ditemukan');
      }
      if (round.status !== 'WAITING_ANSWER') {
        throw new Error('Ronde tidak sedang menunggu jawaban');
      }
      if (round.answererPlayerId !== answererPlayerId) {
        throw new Error('Hanya penjawab yang ditunjuk yang dapat mengirim jawaban');
      }
      const targetExists = round.session.room.players.some((p) => p.id === targetPlayerId);
      if (!targetExists) {
        throw new Error('Pemain yang dipilih tidak ada di room ini');
      }

      await prisma.anjingRound.update({
        where: { id: round.id },
        data: {
          answerTargetPlayerId: targetPlayerId,
          status: 'CHALLENGE_OPEN',
        },
      });

      return this.emitPublicState(code);
    });
  }

  async requestChallenge(
    roomCode: string,
    requesterPlayerId: string,
    roundId: string
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findUnique({
        where: { id: roundId },
        include: {
          session: { include: { room: { include: { players: true } } } },
        },
      });
      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde tidak ditemukan');
      }
      if (round.status !== 'CHALLENGE_OPEN') {
        throw new Error('Fase tantangan sudah ditutup');
      }
      if (
        requesterPlayerId === round.askerPlayerId ||
        requesterPlayerId === round.answererPlayerId
      ) {
        throw new Error('Pembuat maupun penjawab tidak bisa mengajukan tantangan sebagai orang ketiga');
      }
      const playerExists = round.session.room.players.some((p) => p.id === requesterPlayerId);
      if (!playerExists) throw new Error('Peserta tidak valid');

      await prisma.anjingChallengeRequest.upsert({
        where: {
          roundId_requesterPlayerId: {
            roundId: round.id,
            requesterPlayerId,
          },
        },
        update: { status: 'PENDING' },
        create: {
          roundId: round.id,
          requesterPlayerId,
          status: 'PENDING',
        },
      });

      return this.emitPublicState(code);
    });
  }

  async decideChallenger(
    roomCode: string,
    askerPlayerId: string,
    roundId: string,
    challengerPlayerId?: string | null
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findUnique({
        where: { id: roundId },
        include: {
          challenges: true,
          session: { include: { room: true } },
        },
      });
      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde tidak ditemukan');
      }
      if (round.status !== 'CHALLENGE_OPEN') {
        throw new Error('Ronde tidak berada di fase pemilihan penantang');
      }
      if (round.askerPlayerId !== askerPlayerId) {
        throw new Error('Hanya pembuat pertanyaan (Pemain A) yang menentukan penantang Suit');
      }

      let chosenChallengerId = round.askerPlayerId;
      if (challengerPlayerId) {
        const req = round.challenges.find(
          (c) => c.requesterPlayerId === challengerPlayerId && c.status === 'PENDING'
        );
        if (!req) {
          throw new Error('Pemain tersebut tidak sedang mengajukan tantangan');
        }
        chosenChallengerId = challengerPlayerId;
      }

      await prisma.$transaction(async (tx) => {
        if (challengerPlayerId) {
          await tx.anjingChallengeRequest.updateMany({
            where: { roundId: round.id, requesterPlayerId: challengerPlayerId },
            data: { status: 'APPROVED' },
          });
          await tx.anjingChallengeRequest.updateMany({
            where: { roundId: round.id, requesterPlayerId: { not: challengerPlayerId } },
            data: { status: 'REJECTED' },
          });
        } else {
          await tx.anjingChallengeRequest.updateMany({
            where: { roundId: round.id },
            data: { status: 'REJECTED' },
          });
        }

        await tx.anjingRound.update({
          where: { id: round.id },
          data: {
            challengerPlayerId: chosenChallengerId,
            status: 'SUIT_DUEL',
            suitAttempt: 1,
            challengerSuitWins: 0,
            answererSuitWins: 0,
            challengerSuitChoice: null,
            answererSuitChoice: null,
            lastChallengerChoice: null,
            lastAnswererChoice: null,
            lastSuitOutcome: null,
          },
        });
      });

      return this.emitPublicState(code);
    });
  }

  async submitSuit(
    roomCode: string,
    playerId: string,
    roundId: string,
    choice: SuitChoice
  ): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findUnique({
        where: { id: roundId },
        include: { session: { include: { room: true } } },
      });
      if (!round || round.session.room.code !== code) {
        throw new Error('Ronde tidak ditemukan');
      }
      if (round.status !== 'SUIT_DUEL') {
        throw new Error('Duel Suit sedang tidak aktif');
      }

      const isChallenger = playerId === round.challengerPlayerId;
      const isAnswerer = playerId === round.answererPlayerId;
      if (!isChallenger && !isAnswerer) {
        throw new Error('Kamu bukan peserta duel Suit ronde ini');
      }

      if (isChallenger && round.challengerSuitChoice) {
        throw new Error('Kamu sudah mengunci pilihan Suit ronde ini');
      }
      if (isAnswerer && round.answererSuitChoice) {
        throw new Error('Kamu sudah mengunci pilihan Suit ronde ini');
      }

      const updated = await prisma.anjingRound.update({
        where: { id: round.id },
        data: isChallenger ? { challengerSuitChoice: choice } : { answererSuitChoice: choice },
      });

      if (!updated.challengerSuitChoice || !updated.answererSuitChoice) {
        return this.emitPublicState(code);
      }

      const cChoice = updated.challengerSuitChoice as SuitChoice;
      const aChoice = updated.answererSuitChoice as SuitChoice;
      const outcome = resolveSuit(cChoice, aChoice);

      if (outcome === 'DRAW') {
        await prisma.anjingRound.update({
          where: { id: round.id },
          data: {
            lastChallengerChoice: cChoice,
            lastAnswererChoice: aChoice,
            lastSuitOutcome: 'DRAW',
            challengerSuitChoice: null,
            answererSuitChoice: null,
            suitAttempt: updated.suitAttempt + 1,
          },
        });
      } else if (outcome === 'ANSWERER_WON') {
        const nextAnswererWins = updated.answererSuitWins + 1;
        if (nextAnswererWins >= ANJING_SUIT_WINS_TO_VICTORY) {
          await prisma.anjingRound.update({
            where: { id: round.id },
            data: {
              status: 'ENDED_SECRET',
              answererSuitWins: nextAnswererWins,
              lastChallengerChoice: cChoice,
              lastAnswererChoice: aChoice,
              lastSuitOutcome: 'ANSWERER_WON',
              questionRevealed: false,
              endedAt: new Date(),
            },
          });
        } else {
          await prisma.anjingRound.update({
            where: { id: round.id },
            data: {
              answererSuitWins: nextAnswererWins,
              lastChallengerChoice: cChoice,
              lastAnswererChoice: aChoice,
              lastSuitOutcome: 'ANSWERER_WON',
              challengerSuitChoice: null,
              answererSuitChoice: null,
              suitAttempt: updated.suitAttempt + 1,
            },
          });
        }
      } else {
        const nextChallengerWins = updated.challengerSuitWins + 1;
        if (nextChallengerWins >= ANJING_SUIT_WINS_TO_VICTORY) {
          await prisma.anjingRound.update({
            where: { id: round.id },
            data: {
              status: 'ENDED_REVEALED',
              challengerSuitWins: nextChallengerWins,
              lastChallengerChoice: cChoice,
              lastAnswererChoice: aChoice,
              lastSuitOutcome: 'CHALLENGER_WON',
              questionRevealed: true,
              endedAt: new Date(),
            },
          });
        } else {
          await prisma.anjingRound.update({
            where: { id: round.id },
            data: {
              challengerSuitWins: nextChallengerWins,
              lastChallengerChoice: cChoice,
              lastAnswererChoice: aChoice,
              lastSuitOutcome: 'CHALLENGER_WON',
              challengerSuitChoice: null,
              answererSuitChoice: null,
              suitAttempt: updated.suitAttempt + 1,
            },
          });
        }
      }

      return this.emitPublicState(code);
    });
  }

  async skipRound(roomCode: string): Promise<RoomStateDTO> {
    return this.runLocked(roomCode, async () => {
      const code = roomCode.trim().toUpperCase();
      const round = await prisma.anjingRound.findFirst({
        where: {
          status: {
            in: ['WRITING_QUESTION', 'WAITING_ANSWER', 'CHALLENGE_OPEN', 'SUIT_DUEL'],
          },
          session: { status: 'ACTIVE', room: { code } },
        },
        orderBy: { roundNumber: 'desc' },
      });

      if (round) {
        await prisma.anjingRound.update({
          where: { id: round.id },
          data: { status: 'SKIPPED', endedAt: new Date() },
        });
      }

      return this.emitPublicState(code);
    });
  }
}

export const anjingEngine = new AnjingEngine();
