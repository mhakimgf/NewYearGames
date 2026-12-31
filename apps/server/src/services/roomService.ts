import crypto from 'node:crypto';
import { DEFAULT_PARTICIPANTS } from '@sipaling/config';
import type {
  ActiveRoundDTO,
  AwardDTO,
  GameType,
  PlayerPublic,
  PlayerStatsDTO,
  QuestionCategory,
  RoomStateDTO,
  RoundResultDTO,
} from '@sipaling/shared';
import { prisma } from '../db';
import { buildAnjingState } from '../engine/anjingEngine';
import { generateToken, hashToken, verifyToken } from './auth';
import { buildRoundResult } from '../games/siPaling';
import { computeSessionStats } from '../scoring/awardsEngine';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function buildPlayerAvatarUrl(
  roomCode: string,
  playerId: string,
  hasAvatar: boolean,
  avatarUpdatedAt?: Date | null
): string | null {
  if (!hasAvatar) return null;
  const v = avatarUpdatedAt ? avatarUpdatedAt.getTime() : 1;
  return `/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}/avatar?v=${v}`;
}

function createRandomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export async function generateUniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const code = createRandomCode(6);
    const existing = await prisma.room.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  throw new Error('Gagal membuat kode room unik');
}

export async function createRoom(gameType: GameType = 'SI_PALING'): Promise<{
  code: string;
  hostToken: string;
  state: RoomStateDTO;
}> {
  const code = await generateUniqueRoomCode();
  const hostToken = generateToken();
  const hostTokenHash = hashToken(hostToken);

  await prisma.$transaction(async (tx) => {
    const room = await tx.room.create({
      data: {
        code,
        hostTokenHash,
        status: 'LOBBY',
        gameType,
      },
    });

    await tx.gameSession.create({
      data: {
        roomId: room.id,
        status: 'ACTIVE',
        gameType,
        currentRoundNumber: 0,
      },
    });

    await tx.player.createMany({
      data: DEFAULT_PARTICIPANTS.map((name, idx) => ({
        roomId: room.id,
        name,
        sortOrder: idx + 1,
        isClaimed: false,
        isConnected: false,
      })),
    });
  });

  const state = await getRoomState(code);
  return { code, hostToken, state };
}

export async function findPlayerByToken(roomCode: string, playerToken: string) {
  const room = await prisma.room.findUnique({
    where: { code: roomCode.toUpperCase() },
    include: {
      players: {
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
  if (!room) return null;

  for (const player of room.players) {
    if (verifyToken(playerToken, player.sessionTokenHash)) {
      return { room, player };
    }
  }
  return null;
}

export async function getRoomState(roomCode: string, viewerPlayerId?: string): Promise<RoomStateDTO> {
  const code = roomCode.trim().toUpperCase();
  const room = await prisma.room.findUnique({
    where: { code },
    include: {
      players: {
        orderBy: { sortOrder: 'asc' },
      },
      sessions: {
        where: { status: { in: ['ACTIVE', 'FINISHED'] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          rounds: {
            orderBy: { roundNumber: 'desc' },
            include: {
              question: true,
              votes: {
                select: {
                  targetPlayerId: true,
                  voterPlayerId: true,
                },
              },
            },
          },
          awards: {
            orderBy: { createdAt: 'asc' },
          },
          anjingRounds: {
            orderBy: { roundNumber: 'desc' },
            include: {
              challenges: {
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      },
    },
  });

  if (!room) {
    throw new Error('Room tidak ditemukan');
  }

  const players: PlayerPublic[] = room.players
    .map((p) => ({
      id: p.id,
      name: p.name,
      sortOrder: p.sortOrder,
      isClaimed: p.isClaimed,
      isConnected: p.isConnected,
      avatarUrl: buildPlayerAvatarUrl(room.code, p.id, Boolean(p.avatarData), p.avatarUpdatedAt),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));

  const connectedCount = players.filter((p) => p.isConnected).length;
  const claimedCount = players.filter((p) => p.isClaimed).length;
  const totalPlayers = players.length;
  const activeTotalPlayers = claimedCount > 0 ? claimedCount : totalPlayers;

  const session = room.sessions[0] ?? null;
  const rounds = session?.rounds ?? [];
  const completedRoundsCount = rounds.filter((r) => r.status === 'REVEALED').length;

  // Most recent non-skipped round is the active round on display
  const latestDisplayRound = rounds.find((r) => r.status !== 'SKIPPED') ?? null;

  let activeRound: ActiveRoundDTO | null = null;
  let myHasVoted: boolean | undefined = viewerPlayerId ? false : undefined;

  if (latestDisplayRound) {
    let result: RoundResultDTO | undefined;
    if (latestDisplayRound.status === 'CLOSED' || latestDisplayRound.status === 'REVEALED') {
      if (latestDisplayRound.status === 'REVEALED') {
        result = buildRoundResult({
          roundId: latestDisplayRound.id,
          roundNumber: latestDisplayRound.roundNumber,
          questionText: latestDisplayRound.question.text,
          questionCategory: latestDisplayRound.question.category as QuestionCategory,
          players,
          votes: latestDisplayRound.votes.map((v) => ({ targetPlayerId: v.targetPlayerId })),
        });
      }
    }

    if (viewerPlayerId) {
      myHasVoted = latestDisplayRound.votes.some((v) => v.voterPlayerId === viewerPlayerId);
    }

    activeRound = {
      id: latestDisplayRound.id,
      roundNumber: latestDisplayRound.roundNumber,
      questionId: latestDisplayRound.questionId,
      questionText: latestDisplayRound.question.text,
      questionCategory: latestDisplayRound.question.category as QuestionCategory,
      status: latestDisplayRound.status,
      durationSeconds: latestDisplayRound.durationSeconds,
      startedAt: latestDisplayRound.startedAt ? latestDisplayRound.startedAt.toISOString() : null,
      endsAt: latestDisplayRound.endsAt ? latestDisplayRound.endsAt.toISOString() : null,
      votedCount: latestDisplayRound.votes.length,
      connectedCount,
      totalPlayers: activeTotalPlayers,
      result,
    };
  }

  const awards: AwardDTO[] = (session?.awards ?? []).map((a) => ({
    code: a.code,
    title: a.title,
    description: a.description,
    winnerPlayerIds: a.winnerPlayerIds,
    winnerNames: a.winnerNames,
    metricValue: a.metricValue,
  }));

  const stats: PlayerStatsDTO[] = session
    ? computeSessionStats(
        players,
        rounds.map((r) => ({
          id: r.id,
          status: r.status,
          questionText: r.question.text,
          winnerPlayerIds: r.winnerPlayerIds,
          votes: r.votes.map((v) => ({
            voterPlayerId: v.voterPlayerId,
            targetPlayerId: v.targetPlayerId,
          })),
        }))
      )
    : [];

  const anjing =
    room.gameType === 'GAME_ANJING'
      ? buildAnjingState(players, session?.anjingRounds ?? [], viewerPlayerId)
      : null;

  return {
    roomId: room.id,
    code: room.code,
    status: room.status,
    gameType: room.gameType as GameType,
    serverNow: Date.now(),
    players,
    connectedCount,
    claimedCount,
    totalPlayers,
    currentRoundNumber: session?.currentRoundNumber ?? 0,
    activeRound,
    completedRoundsCount,
    awards,
    stats,
    anjing,
    myPlayerId: viewerPlayerId,
    myHasVoted,
  };
}

export async function addLobbyPlayer(roomCode: string, name: string): Promise<PlayerPublic> {
  const code = roomCode.trim().toUpperCase();
  const room = await prisma.room.findUnique({
    where: { code },
    include: { players: { orderBy: { sortOrder: 'desc' }, take: 1 } },
  });
  if (!room) throw new Error('Room tidak ditemukan');
  if (room.status !== 'LOBBY') throw new Error('Peserta hanya bisa ditambah saat di lobby');

  const trimmed = name.trim();
  const duplicate = await prisma.player.findFirst({
    where: { roomId: room.id, name: { equals: trimmed, mode: 'insensitive' } },
  });
  if (duplicate) throw new Error('Nama peserta sudah ada di room ini');

  const nextOrder = (room.players[0]?.sortOrder ?? 0) + 1;
  const created = await prisma.player.create({
    data: {
      roomId: room.id,
      name: trimmed,
      sortOrder: nextOrder,
    },
  });

  return {
    id: created.id,
    name: created.name,
    sortOrder: created.sortOrder,
    isClaimed: created.isClaimed,
    isConnected: created.isConnected,
    avatarUrl: null,
  };
}

export async function renameLobbyPlayer(roomCode: string, playerId: string, name: string): Promise<PlayerPublic> {
  const code = roomCode.trim().toUpperCase();
  const room = await prisma.room.findUnique({ where: { code } });
  if (!room) throw new Error('Room tidak ditemukan');
  if (room.status !== 'LOBBY') throw new Error('Nama peserta hanya bisa diubah saat di lobby');

  const trimmed = name.trim();
  const existing = await prisma.player.findFirst({
    where: { id: playerId, roomId: room.id },
  });
  if (!existing) throw new Error('Peserta tidak ditemukan');

  const duplicate = await prisma.player.findFirst({
    where: {
      roomId: room.id,
      id: { not: playerId },
      name: { equals: trimmed, mode: 'insensitive' },
    },
  });
  if (duplicate) throw new Error('Nama peserta sudah dipakai di room ini');

  const updated = await prisma.player.update({
    where: { id: playerId },
    data: { name: trimmed },
  });

  return {
    id: updated.id,
    name: updated.name,
    sortOrder: updated.sortOrder,
    isClaimed: updated.isClaimed,
    isConnected: updated.isConnected,
    avatarUrl: buildPlayerAvatarUrl(
      room.code,
      updated.id,
      Boolean(updated.avatarData),
      updated.avatarUpdatedAt
    ),
  };
}

export async function removeLobbyPlayer(roomCode: string, playerId: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const room = await prisma.room.findUnique({ where: { code } });
  if (!room) throw new Error('Room tidak ditemukan');
  if (room.status !== 'LOBBY') throw new Error('Peserta hanya bisa dihapus saat di lobby');

  const player = await prisma.player.findFirst({
    where: { id: playerId, roomId: room.id },
  });
  if (!player) throw new Error('Peserta tidak ditemukan');

  await prisma.player.delete({ where: { id: playerId } });
}

export async function releasePlayerClaim(roomCode: string, playerId: string): Promise<void> {
  const code = roomCode.trim().toUpperCase();
  const room = await prisma.room.findUnique({ where: { code } });
  if (!room) throw new Error('Room tidak ditemukan');

  const player = await prisma.player.findFirst({
    where: { id: playerId, roomId: room.id },
  });
  if (!player) throw new Error('Peserta tidak ditemukan');

  await prisma.player.update({
    where: { id: playerId },
    data: {
      isClaimed: false,
      isConnected: false,
      sessionTokenHash: null,
      avatarData: null,
      avatarUpdatedAt: null,
    },
  });
}

export async function getPlayerAvatar(
  roomCode: string,
  playerId: string
): Promise<{ mimeType: string; buffer: Buffer } | null> {
  const player = await prisma.player.findFirst({
    where: {
      id: playerId,
      room: { code: roomCode.trim().toUpperCase() },
    },
    select: {
      avatarData: true,
      avatarUpdatedAt: true,
    },
  });
  if (!player?.avatarData) return null;

  const match = player.avatarData.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) return null;

  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  return { mimeType, buffer };
}
