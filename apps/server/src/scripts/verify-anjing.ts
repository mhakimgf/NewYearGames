import assert from 'node:assert/strict';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { io as ioClient, type Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import { SOCKET_EVENTS, type RoomStateDTO, type SocketAck } from '@sipaling/shared';
import { apiRouter } from '../api';
import { prisma } from '../db';
import { registerSocketHandlers } from '../socket';

function emitAck<T>(socket: Socket, event: string, payload?: unknown): Promise<SocketAck<T>> {
  return new Promise((resolve) => {
    socket.timeout(6000).emit(event, payload, (err: Error | null, res: SocketAck<T>) => {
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
  console.log(`[verify-anjing] Ephemeral server running at ${baseUrl}`);

  let createdRoomCode = '';

  try {
    // 1. Create room in GAME_ANJING mode
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameType: 'GAME_ANJING' }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      code: string;
      hostToken: string;
      state: RoomStateDTO;
    };
    createdRoomCode = created.code;
    assert.equal(created.state.gameType, 'GAME_ANJING');

    const [pA, pB, pC, pD] = created.state.players;

    const hostSocket = await connectSocket(baseUrl);
    const displaySocket = await connectSocket(baseUrl);
    const sockA = await connectSocket(baseUrl);
    const sockB = await connectSocket(baseUrl);
    const sockC = await connectSocket(baseUrl);
    const sockD = await connectSocket(baseUrl);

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

    const joinA = await emitAck<{ playerToken: string }>(sockA, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: pA.id,
    });
    const joinB = await emitAck<{ playerToken: string }>(sockB, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: pB.id,
    });
    const joinC = await emitAck<{ playerToken: string }>(sockC, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: pC.id,
    });
    const joinD = await emitAck<{ playerToken: string }>(sockD, SOCKET_EVENTS.ROOM_JOIN, {
      role: 'player',
      roomCode: createdRoomCode,
      playerId: pD.id,
    });
    assert(joinA.ok && joinB.ok && joinC.ok && joinD.ok);
    const tokenB = joinB.data!.playerToken;
    const tokenC = joinC.data!.playerToken;

    // Spy on all ROOM_STATE broadcasts & private ANJING_SECRET_QUESTION events
    const displayBroadcasts: RoomStateDTO[] = [];
    const secretForB: Array<{ roundId: string; secretQuestionText: string }> = [];
    const secretForC: Array<{ roundId: string; secretQuestionText: string }> = [];

    displaySocket.on(SOCKET_EVENTS.ROOM_STATE, (s: RoomStateDTO) => displayBroadcasts.push(s));
    sockB.on(SOCKET_EVENTS.ANJING_SECRET_QUESTION, (p) => secretForB.push(p));
    sockC.on(SOCKET_EVENTS.ANJING_SECRET_QUESTION, (p) => secretForC.push(p));

    // 2. Start Game & Round 1 with A as Asker
    assert.equal((await emitAck(hostSocket, SOCKET_EVENTS.GAME_START)).ok, true);
    const r1Start = await emitAck<RoomStateDTO>(hostSocket, SOCKET_EVENTS.ANJING_START_ROUND, {
      askerPlayerId: pA.id,
    });
    assert.equal(r1Start.ok, true);
    const round1Id = r1Start.data!.anjing!.activeRound!.id;
    assert.equal(r1Start.data!.anjing!.activeRound!.askerPlayerId, pA.id);

    // A cannot select A as Answerer
    const selfAskFail = await emitAck(sockA, SOCKET_EVENTS.ANJING_SUBMIT_QUESTION, {
      roundId: round1Id,
      questionText: 'Siapa paling bau?',
      answererPlayerId: pA.id,
    });
    assert.equal(selfAskFail.ok, false, 'Asker and Answerer must be different people');

    // A submits secret question to B
    const secretQ1 = 'Siapa orang paling bau di sini?';
    const q1Ack = await emitAck<RoomStateDTO>(sockA, SOCKET_EVENTS.ANJING_SUBMIT_QUESTION, {
      roundId: round1Id,
      questionText: secretQ1,
      answererPlayerId: pB.id,
    });
    assert.equal(q1Ack.ok, true);
    await new Promise((r) => setTimeout(r, 150));

    // Verify B received secret question, C did NOT
    assert.equal(secretForB.length, 1);
    assert.equal(secretForB[0].secretQuestionText, secretQ1);
    assert.equal(secretForC.length, 0, 'Other players must NOT receive secret question');

    // Verify REST GET for B exposes secretQuestionText, while C & public see NULL/undefined
    const stateForB = (await (
      await fetch(`${baseUrl}/api/rooms/${createdRoomCode}`, {
        headers: { 'x-player-token': tokenB },
      })
    ).json()) as RoomStateDTO;
    const stateForC = (await (
      await fetch(`${baseUrl}/api/rooms/${createdRoomCode}`, {
        headers: { 'x-player-token': tokenC },
      })
    ).json()) as RoomStateDTO;

    assert.equal(stateForB.anjing?.activeRound?.secretQuestionText, secretQ1);
    assert.equal(stateForC.anjing?.activeRound?.secretQuestionText, undefined);
    assert.equal(stateForC.anjing?.activeRound?.revealedQuestionText, null);

    // 3. B answers D -> public sees D, question remains secret
    const ans1Ack = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_ANSWER, {
      roundId: round1Id,
      targetPlayerId: pD.id,
    });
    assert.equal(ans1Ack.ok, true);
    assert.equal(ans1Ack.data!.anjing!.activeRound!.status, 'CHALLENGE_OPEN');
    assert.equal(ans1Ack.data!.anjing!.activeRound!.answerTargetPlayerId, pD.id);
    assert.equal(ans1Ack.data!.anjing!.activeRound!.revealedQuestionText, null);

    // 4. C challenges B, and A approves C
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_REQUEST_CHALLENGE, { roundId: round1Id })).ok,
      true
    );
    const decideAck = await emitAck<RoomStateDTO>(sockA, SOCKET_EVENTS.ANJING_DECIDE_CHALLENGER, {
      roundId: round1Id,
      challengerPlayerId: pC.id,
    });
    assert.equal(decideAck.ok, true);
    assert.equal(decideAck.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(decideAck.data!.anjing!.activeRound!.challengerPlayerId, pC.id);

    // 5. Suit Race-to-3:
    // Clash 1: Draw (BATU vs BATU) -> 0-0, attempt 2, SUIT_DUEL
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round1Id, choice: 'BATU' })).ok,
      true
    );
    const drawAck = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round1Id,
      choice: 'BATU',
    });
    assert.equal(drawAck.ok, true);
    assert.equal(drawAck.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(drawAck.data!.anjing!.activeRound!.lastSuitOutcome, 'DRAW');
    assert.equal(drawAck.data!.anjing!.activeRound!.suitAttempt, 2);
    assert.equal(drawAck.data!.anjing!.activeRound!.challengerSuitWins, 0);
    assert.equal(drawAck.data!.anjing!.activeRound!.answererSuitWins, 0);

    // Clash 2: Challenger C wins (KERTAS vs BATU) -> 1-0, attempt 3, SUIT_DUEL
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round1Id, choice: 'KERTAS' })).ok,
      true
    );
    const cPoint1Ack = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round1Id,
      choice: 'BATU',
    });
    assert.equal(cPoint1Ack.ok, true);
    assert.equal(cPoint1Ack.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(cPoint1Ack.data!.anjing!.activeRound!.lastSuitOutcome, 'CHALLENGER_WON');
    assert.equal(cPoint1Ack.data!.anjing!.activeRound!.suitAttempt, 3);
    assert.equal(cPoint1Ack.data!.anjing!.activeRound!.challengerSuitWins, 1);
    assert.equal(cPoint1Ack.data!.anjing!.activeRound!.answererSuitWins, 0);

    // Clash 3: Answerer B wins (GUNTING vs BATU) -> 1-1, attempt 4, SUIT_DUEL
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round1Id, choice: 'GUNTING' })).ok,
      true
    );
    const bPoint1Ack = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round1Id,
      choice: 'BATU',
    });
    assert.equal(bPoint1Ack.ok, true);
    assert.equal(bPoint1Ack.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(bPoint1Ack.data!.anjing!.activeRound!.lastSuitOutcome, 'ANSWERER_WON');
    assert.equal(bPoint1Ack.data!.anjing!.activeRound!.suitAttempt, 4);
    assert.equal(bPoint1Ack.data!.anjing!.activeRound!.challengerSuitWins, 1);
    assert.equal(bPoint1Ack.data!.anjing!.activeRound!.answererSuitWins, 1);

    // Clash 4: Answerer B wins (KERTAS vs GUNTING) -> 1-2, attempt 5, SUIT_DUEL
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round1Id, choice: 'KERTAS' })).ok,
      true
    );
    const bPoint2Ack = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round1Id,
      choice: 'GUNTING',
    });
    assert.equal(bPoint2Ack.ok, true);
    assert.equal(bPoint2Ack.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(bPoint2Ack.data!.anjing!.activeRound!.lastSuitOutcome, 'ANSWERER_WON');
    assert.equal(bPoint2Ack.data!.anjing!.activeRound!.suitAttempt, 5);
    assert.equal(bPoint2Ack.data!.anjing!.activeRound!.challengerSuitWins, 1);
    assert.equal(bPoint2Ack.data!.anjing!.activeRound!.answererSuitWins, 2);

    // Clash 5: Answerer B wins (BATU vs KERTAS) -> 1-3, ENDED_SECRET!
    assert.equal(
      (await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round1Id, choice: 'BATU' })).ok,
      true
    );
    const bWinAck = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round1Id,
      choice: 'KERTAS',
    });
    assert.equal(bWinAck.ok, true);
    assert.equal(bWinAck.data!.anjing!.activeRound!.status, 'ENDED_SECRET');
    assert.equal(bWinAck.data!.anjing!.activeRound!.challengerSuitWins, 1);
    assert.equal(bWinAck.data!.anjing!.activeRound!.answererSuitWins, 3);
    assert.equal(bWinAck.data!.anjing!.activeRound!.questionRevealed, false);
    assert.equal(bWinAck.data!.anjing!.activeRound!.revealedQuestionText, null);

    // Verify display NEVER saw secretQ1 during Round 1
    for (const s of displayBroadcasts) {
      assert.equal(s.anjing?.activeRound?.secretQuestionText, undefined);
      assert.notEqual(s.anjing?.activeRound?.revealedQuestionText, secretQ1);
    }

    // 6. Round 2: B triggers ANJING_NEXT_ROUND -> B automatically becomes Asker!
    const r2Ack = await emitAck<RoomStateDTO>(sockB, SOCKET_EVENTS.ANJING_NEXT_ROUND, {});
    assert.equal(r2Ack.ok, true);
    const r2Anjing = r2Ack.data!.anjing!;
    assert.equal(r2Anjing.activeRound!.askerPlayerId, pB.id, 'Pemain B must become next Asker');
    assert.equal(r2Anjing.minAskCount, 0);
    assert(!r2Anjing.leastAskerIds.includes(pA.id));
    assert(!r2Anjing.leastAskerIds.includes(pB.id));
    assert(r2Anjing.leastAskerIds.includes(pC.id));
    assert(r2Anjing.leastAskerIds.includes(pD.id));

    const round2Id = r2Anjing.activeRound!.id;
    const secretQ2 = 'Siapa paling sering telat?';
    assert.equal(
      (
        await emitAck(sockB, SOCKET_EVENTS.ANJING_SUBMIT_QUESTION, {
          roundId: round2Id,
          questionText: secretQ2,
          answererPlayerId: pC.id,
        })
      ).ok,
      true
    );
    assert.equal(
      (
        await emitAck(sockC, SOCKET_EVENTS.ANJING_SUBMIT_ANSWER, {
          roundId: round2Id,
          targetPlayerId: pA.id,
        })
      ).ok,
      true
    );

    // B chooses direct duel (B vs C)
    assert.equal(
      (
        await emitAck(sockB, SOCKET_EVENTS.ANJING_DECIDE_CHALLENGER, {
          roundId: round2Id,
          challengerPlayerId: null,
        })
      ).ok,
      true
    );

    // B (challenger) beats C 3-0 (1-0 -> 2-0 -> 3-0) -> ENDED_REVEALED!
    assert.equal(
      (await emitAck(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round2Id, choice: 'KERTAS' }))
        .ok,
      true
    );
    const r2p1 = await emitAck<RoomStateDTO>(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round2Id,
      choice: 'BATU',
    });
    assert.equal(r2p1.ok, true);
    assert.equal(r2p1.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(r2p1.data!.anjing!.activeRound!.challengerSuitWins, 1);

    assert.equal(
      (await emitAck(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round2Id, choice: 'BATU' }))
        .ok,
      true
    );
    const r2p2 = await emitAck<RoomStateDTO>(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round2Id,
      choice: 'GUNTING',
    });
    assert.equal(r2p2.ok, true);
    assert.equal(r2p2.data!.anjing!.activeRound!.status, 'SUIT_DUEL');
    assert.equal(r2p2.data!.anjing!.activeRound!.challengerSuitWins, 2);

    assert.equal(
      (await emitAck(sockB, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, { roundId: round2Id, choice: 'GUNTING' }))
        .ok,
      true
    );
    const revealAck = await emitAck<RoomStateDTO>(sockC, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
      roundId: round2Id,
      choice: 'KERTAS',
    });
    assert.equal(revealAck.ok, true);
    assert.equal(revealAck.data!.anjing!.activeRound!.status, 'ENDED_REVEALED');
    assert.equal(revealAck.data!.anjing!.activeRound!.challengerSuitWins, 3);
    assert.equal(revealAck.data!.anjing!.activeRound!.answererSuitWins, 0);
    assert.equal(revealAck.data!.anjing!.activeRound!.questionRevealed, true);
    assert.equal(revealAck.data!.anjing!.activeRound!.revealedQuestionText, secretQ2);

    hostSocket.disconnect();
    displaySocket.disconnect();
    sockA.disconnect();
    sockB.disconnect();
    sockC.disconnect();
    sockD.disconnect();
    await new Promise((r) => setTimeout(r, 200));

    console.log('[verify-anjing] ALL GAME ANJING ASSERTIONS PASSED!');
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
  console.error('[verify-anjing] FAILED:', err);
  process.exit(1);
});
