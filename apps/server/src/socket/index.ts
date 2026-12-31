import type { Server, Socket } from 'socket.io';
import {
  JoinRoomSchema,
  SOCKET_EVENTS,
  StartRoundSchema,
  SubmitVoteSchema,
  type SocketAck,
} from '@sipaling/shared';
import { prisma } from '../db';
import { gameEngine } from '../engine/gameEngine';
import { generateToken, hashToken, verifyRoomHostToken, verifyToken } from '../services/auth';
import { createRoom, findPlayerByToken, getRoomState, releasePlayerClaim } from '../services/roomService';

interface SocketMeta {
  roomCode?: string;
  role?: 'host' | 'player' | 'display';
  playerId?: string;
  tokens: number;
  lastRefill: number;
}

const RATE_MAX_TOKENS = 30;
const RATE_REFILL_PER_MS = 15 / 1000;

function allowSocketEvent(meta: SocketMeta): boolean {
  const now = Date.now();
  const elapsed = now - meta.lastRefill;
  meta.tokens = Math.min(RATE_MAX_TOKENS, meta.tokens + elapsed * RATE_REFILL_PER_MS);
  meta.lastRefill = now;
  if (meta.tokens < 1) return false;
  meta.tokens -= 1;
  return true;
}

function reply<T>(ack: unknown, payload: SocketAck<T>): void {
  if (typeof ack === 'function') {
    (ack as (res: SocketAck<T>) => void)(payload);
  }
}

export function registerSocketHandlers(io: Server): void {
  gameEngine.attachIO(io);

  io.on('connection', (socket: Socket) => {
    const meta: SocketMeta = {
      tokens: RATE_MAX_TOKENS,
      lastRefill: Date.now(),
    };

    const guardRate = (ack: unknown): boolean => {
      if (!allowSocketEvent(meta)) {
        reply(ack, { ok: false, error: 'Terlalu banyak aksi dalam waktu singkat, coba sesaat lagi' });
        return false;
      }
      return true;
    };

    const requireHostSocket = async (ack: unknown): Promise<string | null> => {
      if (!meta.roomCode || meta.role !== 'host') {
        reply(ack, { ok: false, error: 'Akses ditolak: hanya host yang bisa melakukan aksi ini' });
        return null;
      }
      return meta.roomCode;
    };

    socket.on(SOCKET_EVENTS.ROOM_CREATE, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      try {
        const created = await createRoom();
        meta.roomCode = created.code;
        meta.role = 'host';
        meta.playerId = undefined;
        await socket.join(created.code);
        reply(ack, { ok: true, data: created });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal membuat room' });
      }
    });

    socket.on(SOCKET_EVENTS.ROOM_JOIN, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      try {
        const parsed = JoinRoomSchema.safeParse(rawPayload);
        if (!parsed.success) {
          reply(ack, { ok: false, error: parsed.error.issues[0]?.message ?? 'Data join tidak valid' });
          return;
        }

        const payload = parsed.data;
        const code = payload.roomCode;
        const room = await prisma.room.findUnique({
          where: { code },
          include: { players: true },
        });
        if (!room) {
          reply(ack, { ok: false, error: 'Room tidak ditemukan' });
          return;
        }

        if (payload.role === 'host') {
          const validHost = await verifyRoomHostToken(code, payload.hostToken);
          if (!validHost) {
            reply(ack, { ok: false, error: 'Token host tidak valid' });
            return;
          }
          meta.roomCode = code;
          meta.role = 'host';
          meta.playerId = undefined;
          await socket.join(code);
          const state = await getRoomState(code);
          reply(ack, { ok: true, data: { role: 'host', state } });
          return;
        }

        if (payload.role === 'display') {
          meta.roomCode = code;
          meta.role = 'display';
          meta.playerId = undefined;
          await socket.join(code);
          const state = await getRoomState(code);
          reply(ack, { ok: true, data: { role: 'display', state } });
          return;
        }

        // Player join or reconnect
        let targetPlayer = payload.playerId
          ? room.players.find((p) => p.id === payload.playerId)
          : undefined;

        if (!targetPlayer && payload.playerToken) {
          const matched = await findPlayerByToken(code, payload.playerToken);
          targetPlayer = matched?.player;
        }

        if (!targetPlayer) {
          reply(ack, { ok: false, error: 'Peserta tidak ditemukan di room ini' });
          return;
        }

        let issuedToken: string | undefined;

        if (targetPlayer.isClaimed) {
          const validExisting =
            payload.playerToken && verifyToken(payload.playerToken, targetPlayer.sessionTokenHash);
          if (!validExisting) {
            reply(ack, {
              ok: false,
              error: `Nama "${targetPlayer.name}" sudah dipakai oleh perangkat lain`,
            });
            return;
          }
          await prisma.player.update({
            where: { id: targetPlayer.id },
            data: { isConnected: true, lastSeenAt: new Date() },
          });
        } else {
          issuedToken = generateToken();
          await prisma.player.update({
            where: { id: targetPlayer.id },
            data: {
              isClaimed: true,
              isConnected: true,
              sessionTokenHash: hashToken(issuedToken),
              lastSeenAt: new Date(),
            },
          });
        }

        meta.roomCode = code;
        meta.role = 'player';
        meta.playerId = targetPlayer.id;
        socket.data.playerId = targetPlayer.id;
        socket.data.roomCode = code;
        await socket.join(code);

        const stateForPlayer = await getRoomState(code, targetPlayer.id);
        const publicState = await getRoomState(code);

        socket.to(code).emit(SOCKET_EVENTS.ROOM_PLAYER_JOINED, {
          playerId: targetPlayer.id,
          name: targetPlayer.name,
        });
        io.to(code).emit(SOCKET_EVENTS.ROOM_STATE, publicState);

        reply(ack, {
          ok: true,
          data: {
            role: 'player',
            playerId: targetPlayer.id,
            playerName: targetPlayer.name,
            playerToken: issuedToken ?? payload.playerToken,
            state: stateForPlayer,
          },
        });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal bergabung ke room' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME_START, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const state = await gameEngine.startGame(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal memulai game' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME_ROUND_START, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const parsed = StartRoundSchema.safeParse(rawPayload ?? {});
        if (!parsed.success) {
          reply(ack, { ok: false, error: parsed.error.issues[0]?.message ?? 'Parameter ronde tidak valid' });
          return;
        }
        const state = await gameEngine.startRound(code, parsed.data);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal memulai ronde' });
      }
    });

    socket.on(SOCKET_EVENTS.VOTE_SUBMIT, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      if (!meta.roomCode || meta.role !== 'player' || !meta.playerId) {
        reply(ack, { ok: false, error: 'Kamu harus bergabung sebagai peserta untuk voting' });
        return;
      }
      try {
        const parsed = SubmitVoteSchema.safeParse(rawPayload);
        if (!parsed.success) {
          reply(ack, { ok: false, error: parsed.error.issues[0]?.message ?? 'Data vote tidak valid' });
          return;
        }
        const progress = await gameEngine.submitVote(
          meta.roomCode,
          meta.playerId,
          parsed.data.roundId,
          parsed.data.targetPlayerId
        );
        reply(ack, { ok: true, data: progress });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal mengirim vote' });
      }
    });

    socket.on(SOCKET_EVENTS.HOST_END_VOTING, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const state = await gameEngine.closeVoting(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal menutup voting' });
      }
    });

    socket.on(SOCKET_EVENTS.RESULT_REVEAL, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const roundId = typeof rawPayload?.roundId === 'string' ? rawPayload.roundId : undefined;
        const result = await gameEngine.revealResult(code, roundId);
        reply(ack, { ok: true, data: result });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal membuka hasil' });
      }
    });

    socket.on(SOCKET_EVENTS.HOST_SKIP_QUESTION, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const state = await gameEngine.skipQuestion(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal melewati pertanyaan' });
      }
    });

    socket.on(SOCKET_EVENTS.HOST_NEXT_ROUND, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const parsed = StartRoundSchema.safeParse(rawPayload ?? {});
        if (!parsed.success) {
          reply(ack, { ok: false, error: parsed.error.issues[0]?.message ?? 'Parameter ronde tidak valid' });
          return;
        }
        const state = await gameEngine.nextRound(code, parsed.data);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal lanjut ke ronde berikutnya' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME_FINISH, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const state = await gameEngine.finishGame(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal mengakhiri game' });
      }
    });

    socket.on(SOCKET_EVENTS.HOST_RESET_GAME, async (_payload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const state = await gameEngine.resetGame(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal mereset game' });
      }
    });

    socket.on(SOCKET_EVENTS.HOST_RELEASE_PLAYER, async (rawPayload, ack) => {
      if (!guardRate(ack)) return;
      const code = await requireHostSocket(ack);
      if (!code) return;
      try {
        const playerId = typeof rawPayload?.playerId === 'string' ? rawPayload.playerId : '';
        if (!playerId) {
          reply(ack, { ok: false, error: 'playerId wajib diisi' });
          return;
        }
        await releasePlayerClaim(code, playerId);
        const state = await gameEngine.broadcastRoomState(code);
        reply(ack, { ok: true, data: state });
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal mereset sesi peserta' });
      }
    });

    socket.on('disconnect', async () => {
      if (!meta.roomCode || meta.role !== 'player' || !meta.playerId) return;
      const code = meta.roomCode;
      const playerId = meta.playerId;

      try {
        // Only mark offline if no other active socket holds this same playerId
        const socketsInRoom = await io.in(code).fetchSockets();
        const stillConnectedElsewhere = socketsInRoom.some(
          (s) => s.id !== socket.id && s.data?.playerId === playerId
        );
        if (stillConnectedElsewhere) return;

        await prisma.player.updateMany({
          where: { id: playerId },
          data: { isConnected: false, lastSeenAt: new Date() },
        });

        const state = await getRoomState(code);
        io.to(code).emit(SOCKET_EVENTS.ROOM_PLAYER_LEFT, { playerId });
        io.to(code).emit(SOCKET_EVENTS.ROOM_STATE, state);
      } catch (err) {
        console.error('[Socket] Disconnect cleanup error:', err);
      }
    });

    // Attach playerId onto socket.data on join so fetchSockets() can check it cleanly
    socket.use((packet, next) => {
      if (meta.playerId) {
        socket.data.playerId = meta.playerId;
      }
      if (packet[0] === SOCKET_EVENTS.ROOM_JOIN) {
        next();
        return;
      }
      next();
    });
  });
}
