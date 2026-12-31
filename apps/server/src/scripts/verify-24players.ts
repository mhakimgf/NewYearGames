import assert from 'node:assert/strict';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { io as ioClient, type Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import {
  SOCKET_EVENTS,
  type RoomStateDTO,
  type RoundResultDTO,
  type SocketAck,
  type VotingProgressDTO,
} from '@sipaling/shared';
import { apiRouter } from '../api';
import { prisma } from '../db';
import { registerSocketHandlers } from '../socket';

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<SocketAck<T>> {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err: Error | null, res: SocketAck<T>) => {
      if (err) resolve({ ok: false, error: err.message });
      else resolve(res);
    });
  });
}

async function connectSocket(baseUrl: string): Promise<Socket> {
  const socket = ioClient(baseUrl, {
    transports: ['websocket'],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Socket connect timeout')), 8000);
    socket.on('connect', () => {
      clearTimeout(t);
      resolve();
    });
    socket.on('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });
  return socket;
}

async function waitFor<T>(
  predicate: () => T | undefined,
  timeoutMs = 10000,
  label = 'condition'
): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = predicate();
    if (val !== undefined) return val;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function main() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });
  registerSocketHandlers(io);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  console.log(`[verify-24] Ephemeral server running at ${baseUrl}`);

  let createdRoomCode = '';

  try {
    const createRes = await fetch(`${baseUrl}/api/rooms`, { method: 'POST' });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      code: string;
      hostToken: string;
      state: RoomStateDTO;
    };
    createdRoomCode = created.code;
    const players = created.state.players;
    assert.equal(players.length, 24, 'Expected 24 participants');

    const hostSocket = await connectSocket(baseUrl);
    const displaySocket = await connectSocket(baseUrl);

    assert.equal(
      (
        await emitAck(hostSocket, SOCKET_EVENTS.ROOM_JOIN, {
          role: 'host',
          roomCode: createdRoomCode,
          hostToken: created.hostToken,
        })
      ).ok,
      true
    );
    assert.equal(
      (
        await emitAck(displaySocket, SOCKET_EVENTS.ROOM_JOIN, {
          role: 'display',
          roomCode: createdRoomCode,
        })
      ).ok,
      true
    );

    // Connect all 24 players simultaneously
    const playerSockets = await Promise.all(players.map(() => connectSocket(baseUrl)));
    const joinResults = await Promise.all(
      playerSockets.map((sock, i) =>
        emitAck<{ playerId: string; playerToken: string; state: RoomStateDTO }>(
          sock,
          SOCKET_EVENTS.ROOM_JOIN,
          { role: 'player', roomCode: createdRoomCode, playerId: players[i].id }
        )
      )
    );
    for (let i = 0; i < 24; i++) {
      assert.equal(joinResults[i].ok, true, `Player ${players[i].name} failed to join`);
    }
    const playerTokens = joinResults.map((r) => r.data!.playerToken);

    // Duplicate claim check
    const dupSocket = await connectSocket(baseUrl);
    const dupRes = await emitAck(dupSocket, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: players[0].id,
    });
    assert.equal(dupRes.ok, false, 'Duplicate player claim must fail');
    dupSocket.disconnect();

    // Start game
    assert.equal((await emitAck(hostSocket, SOCKET_EVENTS.GAME_START)).ok, true);

    let maxProgressCount = 0;
    let closedRound1 = false;
    let revealedResult1: RoundResultDTO | undefined;

    displaySocket.on(SOCKET_EVENTS.VOTE_PROGRESS, (p: VotingProgressDTO) => {
      if (p.votedCount > maxProgressCount) maxProgressCount = p.votedCount;
      assert.equal('voterPlayerId' in (p as unknown as Record<string, unknown>), false);
    });
    displaySocket.on(SOCKET_EVENTS.VOTE_CLOSED, () => {
      closedRound1 = true;
    });
    displaySocket.on(SOCKET_EVENTS.RESULT_UPDATE, (r: RoundResultDTO) => {
      revealedResult1 = r;
    });

    // Round 1: 4s auto-close timer, 24 concurrent votes producing 12-12 tie between players[0] and players[1]
    const r1Ack = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_ROUND_START, {
      durationSeconds: 4,
    });
    assert.equal(r1Ack.ok, true);
    const round1Id = r1Ack.data!.activeRound!.id;

    const voteR1Acks = await Promise.all(
      playerSockets.map((sock, idx) =>
        emitAck<VotingProgressDTO>(sock, SOCKET_EVENTS.VOTE_SUBMIT, {
          roundId: round1Id,
          targetPlayerId: idx < 12 ? players[0].id : players[1].id,
        })
      )
    );
    assert(voteR1Acks.every((a) => a.ok), 'All 24 concurrent votes must succeed');
    assert.equal(maxProgressCount, 24, 'Expected live progress to reach 24/24');

    // Concurrent duplicate votes from 5 players must all fail
    const dupVotes = await Promise.all(
      [0, 1, 2, 3, 4].map((idx) =>
        emitAck(playerSockets[idx], SOCKET_EVENTS.VOTE_SUBMIT, {
          roundId: round1Id,
          targetPlayerId: players[2].id,
        })
      )
    );
    assert(dupVotes.every((a) => !a.ok), 'All duplicate vote attempts must be rejected');

    // Disconnect 3 players mid-round & reconnect with token -> must restore myHasVoted: true
    for (const idx of [0, 10, 23]) {
      playerSockets[idx].disconnect();
    }
    await new Promise((r) => setTimeout(r, 150));
    for (const idx of [0, 10, 23]) {
      playerSockets[idx] = await connectSocket(baseUrl);
      const rejoin = await emitAck<{ state: RoomStateDTO }>(
        playerSockets[idx],
        SOCKET_EVENTS.ROOM_JOIN,
        {
          role: 'player',
          roomCode: createdRoomCode,
          playerId: players[idx].id,
          playerToken: playerTokens[idx],
        }
      );
      assert.equal(rejoin.ok, true);
      assert.equal(rejoin.data!.state.myHasVoted, true, `Player ${idx} reconnect must restore vote`);
    }

    await waitFor(() => (closedRound1 ? true : undefined), 6500, 'Round 1 auto-close');
    const r1Result = await waitFor(() => revealedResult1, 6000, 'Round 1 auto-reveal');
    assert.equal(r1Result.totalVotes, 24);
    assert.equal(r1Result.isTie, true);
    assert.equal(r1Result.winnerVoteCount, 12);
    assert.equal(r1Result.winners.length, 2);

    // Round 2: 24 concurrent votes with single winner (players[5]) via host:end_voting + result:reveal
    const r2Ack = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_ROUND_START, {
      durationSeconds: 20,
    });
    assert.equal(r2Ack.ok, true);
    const round2Id = r2Ack.data!.activeRound!.id;

    const voteR2Acks = await Promise.all(
      playerSockets.map((sock, idx) =>
        emitAck(sock, SOCKET_EVENTS.VOTE_SUBMIT, {
          roundId: round2Id,
          targetPlayerId: idx < 18 ? players[5].id : players[6].id,
        })
      )
    );
    assert(voteR2Acks.every((a) => a.ok), 'All 24 Round 2 votes must succeed');

    assert.equal((await emitAck(hostSocket, SOCKET_EVENTS.HOST_END_VOTING)).ok, true);
    const r2Reveal = await emitAck<RoundResultDTO>(hostSocket, SOCKET_EVENTS.RESULT_REVEAL, {
      roundId: round2Id,
    });
    assert.equal(r2Reveal.ok, true);
    assert.equal(r2Reveal.data!.isTie, false);
    assert.equal(r2Reveal.data!.winners[0].playerId, players[5].id);
    assert.equal(r2Reveal.data!.winnerVoteCount, 18);

    // Round 3: test host:skip_question
    const r3Ack = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_ROUND_START, {
      durationSeconds: 20,
    });
    assert.equal(r3Ack.ok, true);
    const skipAck = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.HOST_SKIP_QUESTION);
    assert.equal(skipAck.ok, true);

    // Finish game -> 8 awards & 48 total votes across 2 completed rounds
    const finishAck = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_FINISH);
    assert.equal(finishAck.ok, true);
    assert.equal(finishAck.data!.status, 'FINISHED');
    assert.equal(finishAck.data!.awards.length, 8);
    assert.equal(finishAck.data!.completedRoundsCount, 2);
    const sumVotes = finishAck.data!.stats.reduce((acc, s) => acc + s.totalVotesReceived, 0);
    assert.equal(sumVotes, 48, 'Expected 48 total votes across 2 rounds');

    // Reset back to lobby
    const resetAck = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.HOST_RESET_GAME);
    assert.equal(resetAck.ok, true);
    assert.equal(resetAck.data!.status, 'LOBBY');

    hostSocket.disconnect();
    displaySocket.disconnect();
    playerSockets.forEach((s) => s.disconnect());
    await new Promise((r) => setTimeout(r, 200));

    console.log('[verify-24] ALL 24-PLAYER SIMULTANEOUS ASSERTIONS PASSED!');
  } finally {
    await new Promise((r) => setTimeout(r, 100));
    io.close();
    server.close();
    if (createdRoomCode) {
      await prisma.room.deleteMany({ where: { code: createdRoomCode } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[verify-24] FAILED:', err);
  process.exit(1);
});
