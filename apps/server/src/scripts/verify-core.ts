import assert from 'node:assert/strict';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { io as ioClient, type Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import { SOCKET_EVENTS, type RoomStateDTO, type RoundResultDTO, type SocketAck, type VotingProgressDTO } from '@sipaling/shared';
import { apiRouter } from '../api';
import { prisma } from '../db';
import { gameEngine } from '../engine/gameEngine';
import { registerSocketHandlers } from '../socket';

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<SocketAck<T>> {
  return new Promise((resolve) => {
    socket.timeout(5000).emit(event, payload, (err: Error | null, res: SocketAck<T>) => {
      if (err) {
        resolve({ ok: false, error: err.message });
      } else {
        resolve(res);
      }
    });
  });
}

async function connectSocket(baseUrl: string): Promise<Socket> {
  const socket = ioClient(baseUrl, {
    transports: ['websocket'],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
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

async function waitFor<T>(predicate: () => T | undefined, timeoutMs = 6000, label = 'condition'): Promise<T> {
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
  console.log(`[verify-core] Ephemeral server running at ${baseUrl}`);

  let createdRoomCode = '';

  try {
    // 1. Create room via REST & verify 24 default participants + 40 seeded questions
    const createRes = await fetch(`${baseUrl}/api/rooms`, { method: 'POST' });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      code: string;
      hostToken: string;
      state: RoomStateDTO;
    };
    createdRoomCode = created.code;
    assert.equal(created.state.players.length, 24, 'Expected 24 default participants');
    assert.equal(created.state.status, 'LOBBY');

    const qRes = await fetch(`${baseUrl}/api/questions?roomCode=${createdRoomCode}`);
    assert.equal(qRes.status, 200);
    const qData = (await qRes.json()) as { questions: Array<{ id: string; text: string }> };
    assert(qData.questions.length >= 40, `Expected >= 40 questions, got ${qData.questions.length}`);

    // 2. Unauthorized host action rejected via REST
    const unauthRes = await fetch(`${baseUrl}/api/rooms/${createdRoomCode}/players`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-host-token': 'invalid-token' },
      body: JSON.stringify({ name: 'Hacker' }),
    });
    assert.equal(unauthRes.status, 403);

    // 3. Connect host, display, and 4 players
    const hostSocket = await connectSocket(baseUrl);
    const displaySocket = await connectSocket(baseUrl);
    const p1Socket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);
    const p3Socket = await connectSocket(baseUrl);
    const p4Socket = await connectSocket(baseUrl);
    const dupSocket = await connectSocket(baseUrl);

    const hostJoin = await emitAck(hostSocket, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'host',
      roomCode: createdRoomCode,
      hostToken: created.hostToken,
    });
    assert.equal(hostJoin.ok, true);

    const displayJoin = await emitAck(displaySocket, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'display',
      roomCode: createdRoomCode,
    });
    assert.equal(displayJoin.ok, true);

    // Unauthorized player trying host:end_voting rejected
    const [p1, p2, p3, p4] = created.state.players;
    const sampleAvatarDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const p1Join = await emitAck<{ playerToken: string; playerId: string; state: RoomStateDTO }>(
      p1Socket,
      SOCKET_EVENTS.ROOM_JOIN,
      { role: 'player', roomCode: createdRoomCode, playerId: p1.id, avatarDataUrl: sampleAvatarDataUrl }
    );
    assert.equal(p1Join.ok, true);
    const p1Token = p1Join.data!.playerToken;
    const p1Public = p1Join.data!.state.players.find((p) => p.id === p1.id)!;
    assert(
      typeof p1Public.avatarUrl === 'string' &&
        /^\/api\/rooms\/.+\/players\/.+\/avatar\?v=\d+$/.test(p1Public.avatarUrl),
      `Expected valid avatarUrl for p1, got ${String(p1Public.avatarUrl)}`
    );
    assert.equal('avatarData' in (p1Public as unknown as Record<string, unknown>), false);
    const avatarRes = await fetch(`${baseUrl}${p1Public.avatarUrl}`);
    assert.equal(avatarRes.status, 200);
    assert((avatarRes.headers.get('content-type') ?? '').includes('image/png'));
    assert.equal(avatarRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
    const avatarBytes = new Uint8Array(await avatarRes.arrayBuffer());
    assert(avatarBytes.byteLength > 0, 'Expected non-empty avatar bytes');

    // Duplicate claim of p1 rejected
    const dupJoin = await emitAck(dupSocket, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: p1.id,
    });
    assert.equal(dupJoin.ok, false, 'Duplicate player claim must be rejected');

    // Unauthorized host command from p1 rejected
    const badHostCmd = await emitAck(p1Socket, SOCKET_EVENTS.GAME_START);
    assert.equal(badHostCmd.ok, false);

    assert.equal(
      (await emitAck(p2Socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode: createdRoomCode,
        playerId: p2.id,
      })).ok,
      true
    );
    assert.equal(
      (await emitAck(p3Socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode: createdRoomCode,
        playerId: p3.id,
      })).ok,
      true
    );
    assert.equal(
      (await emitAck(p4Socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode: createdRoomCode,
        playerId: p4.id,
      })).ok,
      true
    );

    // 4. Start game and Round 1 (3s duration for automatic timer expiry test)
    const startGameAck = await emitAck(hostSocket, SOCKET_EVENTS.GAME_START);
    assert.equal(startGameAck.ok, true);

    const progressPayloads: VotingProgressDTO[] = [];
    let closedEventReceived = false;
    let revealedResult1: RoundResultDTO | undefined;

    displaySocket.on(SOCKET_EVENTS.VOTE_PROGRESS, (p: VotingProgressDTO) => {
      progressPayloads.push(p);
    });
    displaySocket.on(SOCKET_EVENTS.VOTE_CLOSED, () => {
      closedEventReceived = true;
    });
    displaySocket.on(SOCKET_EVENTS.RESULT_UPDATE, (r: RoundResultDTO) => {
      revealedResult1 = r;
    });

    const r1Ack = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_ROUND_START, {
      durationSeconds: 3,
    });
    assert.equal(r1Ack.ok, true);
    const round1Id = r1Ack.data!.activeRound!.id;

    // Self-vote allowed: p1 votes for p1
    const v1 = await emitAck<VotingProgressDTO>(p1Socket, SOCKET_EVENTS.VOTE_SUBMIT, {
      roundId: round1Id,
      targetPlayerId: p1.id,
    });
    assert.equal(v1.ok, true, 'Self-vote must succeed');

    // Duplicate vote rejected
    const v1Dup = await emitAck(p1Socket, SOCKET_EVENTS.VOTE_SUBMIT, {
      roundId: round1Id,
      targetPlayerId: p2.id,
    });
    assert.equal(v1Dup.ok, false, 'Duplicate vote must be rejected');

    // Disconnect p1 and reconnect with token -> must restore myHasVoted: true
    p1Socket.disconnect();
    await new Promise((r) => setTimeout(r, 150));
    const p1Reconnect = await connectSocket(baseUrl);
    const p1Rejoin = await emitAck<{ state: RoomStateDTO }>(p1Reconnect, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: p1.id,
      playerToken: p1Token,
    });
    assert.equal(p1Rejoin.ok, true);
    assert.equal(p1Rejoin.data!.state.myHasVoted, true, 'Reconnect must preserve myHasVoted');

    // p2 votes for p2, p3 votes for p1, p4 votes for p2 -> 2-2 tie between p1 & p2!
    assert.equal(
      (await emitAck(p2Socket, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round1Id, targetPlayerId: p2.id })).ok,
      true
    );
    assert.equal(
      (await emitAck(p3Socket, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round1Id, targetPlayerId: p1.id })).ok,
      true
    );
    assert.equal(
      (await emitAck(p4Socket, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round1Id, targetPlayerId: p2.id })).ok,
      true
    );

    // Verify vote:progress never leaks voter identities
    assert(progressPayloads.length >= 4);
    for (const p of progressPayloads) {
      assert.equal('voterPlayerId' in (p as unknown as Record<string, unknown>), false);
      assert.equal('votes' in (p as unknown as Record<string, unknown>), false);
    }

    // Wait for server-authoritative 3s timer to auto-close + 2.5s auto-reveal
    await waitFor(() => (closedEventReceived ? true : undefined), 5000, 'Round 1 vote:closed');
    const r1Result = await waitFor(() => revealedResult1, 5000, 'Round 1 result:update');
    assert.equal(r1Result.isTie, true, 'Expected tied result');
    assert.equal(r1Result.winnerVoteCount, 2);
    assert.equal(r1Result.winners.length, 2);
    const p1RankEntry = r1Result.rankings.find((entry) => entry.playerId === p1.id);
    assert(p1RankEntry, 'Expected p1 in rankings');
    assert.equal(p1RankEntry.avatarUrl, p1Public.avatarUrl, 'Expected avatarUrl preserved in rankings');

    // 5. Round 2: manual host:end_voting + result:reveal with clear single winner (p3)
    revealedResult1 = undefined;
    const r2Ack = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_ROUND_START, {
      durationSeconds: 20,
    });
    assert.equal(r2Ack.ok, true);
    const round2Id = r2Ack.data!.activeRound!.id;

    assert.equal(
      (await emitAck(p1Reconnect, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round2Id, targetPlayerId: p3.id })).ok,
      true
    );
    assert.equal(
      (await emitAck(p2Socket, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round2Id, targetPlayerId: p3.id })).ok,
      true
    );
    assert.equal(
      (await emitAck(p4Socket, SOCKET_EVENTS.VOTE_SUBMIT, { roundId: round2Id, targetPlayerId: p1.id })).ok,
      true
    );

    assert.equal((await emitAck(hostSocket, SOCKET_EVENTS.HOST_END_VOTING)).ok, true);
    const revealAck = await emitAck<RoundResultDTO>(hostSocket, SOCKET_EVENTS.RESULT_REVEAL, {
      roundId: round2Id,
    });
    assert.equal(revealAck.ok, true);
    assert.equal(revealAck.data!.isTie, false);
    assert.equal(revealAck.data!.winners[0].playerId, p3.id);

    // 6. Finish game -> verify all 8 SI PALING AWARDS 2027 computed & persisted
    const finishAck = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.GAME_FINISH);
    assert.equal(finishAck.ok, true);
    assert.equal(finishAck.data!.status, 'FINISHED');
    assert.equal(finishAck.data!.awards.length, 8, 'Expected 8 awards');

    // Custom name join & case-insensitive duplicate guard
    const customSock = await connectSocket(baseUrl);
    const customJoin = await emitAck<{ playerToken: string; playerId: string; state: RoomStateDTO }>(
      customSock,
      SOCKET_EVENTS.ROOM_JOIN,
      { role: 'player', roomCode: createdRoomCode, playerName: 'Budi Custom' }
    );
    assert.equal(customJoin.ok, true, 'Custom player name join must succeed');
    const customEntry = customJoin.data!.state.players.find(
      (p) => p.name === 'Budi Custom'
    );
    assert(customEntry && customEntry.isClaimed, 'Custom player must exist and be claimed');

    const dupCustomSock = await connectSocket(baseUrl);
    const dupCustomJoin = await emitAck(dupCustomSock, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerName: 'budi custom',
    });
    assert.equal(dupCustomJoin.ok, false, 'Case-insensitive duplicate custom name must be rejected');

    // 7. Reset game -> returns to LOBBY
    const resetAck = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.HOST_RESET_GAME);
    assert.equal(resetAck.ok, true);
    assert.equal(resetAck.data!.status, 'LOBBY');

    customSock.disconnect();
    dupCustomSock.disconnect();

    hostSocket.disconnect();
    displaySocket.disconnect();
    p1Reconnect.disconnect();
    p2Socket.disconnect();
    p3Socket.disconnect();
    p4Socket.disconnect();
    dupSocket.disconnect();
    await new Promise((r) => setTimeout(r, 200));

    console.log('[verify-core] ALL ASSERTIONS PASSED!');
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
  console.error('[verify-core] FAILED:', err);
  process.exit(1);
});
