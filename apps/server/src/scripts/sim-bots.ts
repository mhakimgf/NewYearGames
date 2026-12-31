import { io as ioClient, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS, type RoomStateDTO, type SocketAck, type SuitChoice } from '@sipaling/shared';

const FUNNY_QUESTIONS = [
  'Siapa yang paling sering bilang OTW padahal baru bangun?',
  'Siapa yang paling mungkin salah masuk grup WhatsApp?',
  'Siapa orang paling bau kalau habis begadang?',
  'Siapa yang paling gampang baper pas lihat film?',
  'Siapa yang paling mungkin tiba-tiba nikah diam-diam?',
  'Siapa yang paling sering menghilang pas ditagih patungan?',
  'Siapa yang paling cocok jadi ketua geng dadakan?',
  'Siapa yang paling boros beli jajan malam-malam?',
];

const SUIT_CHOICES: SuitChoice[] = ['BATU', 'GUNTING', 'KERTAS'];

function emitAck<T = unknown>(socket: Socket, event: string, payload?: unknown): Promise<SocketAck<T>> {
  return new Promise((resolve) => {
    socket.timeout(6000).emit(event, payload, (err: Error | null, res: SocketAck<T>) => {
      if (err) resolve({ ok: false, error: err.message });
      else resolve(res ?? { ok: false, error: 'No response' });
    });
  });
}

function randomPick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

async function main() {
  const roomCode = (process.argv[2] ?? '').trim().toUpperCase();
  const requestedCount = Number.parseInt(process.argv[3] ?? '22', 10);
  const serverUrl = (process.argv[4] ?? 'http://127.0.0.1:4000').replace(/\/$/, '');

  if (!roomCode) {
    console.error('Usage: npm run sim:bots -- <ROOM_CODE> [botCount=22] [serverUrl=http://127.0.0.1:4000]');
    process.exit(1);
  }

  const res = await fetch(`${serverUrl}/api/rooms/${encodeURIComponent(roomCode)}`);
  if (!res.ok) {
    console.error(`Room ${roomCode} tidak ditemukan di ${serverUrl}`);
    process.exit(1);
  }

  const initialState = (await res.json()) as RoomStateDTO;
  const available = initialState.players.filter((p) => !p.isClaimed);
  const botsToSpawn = available.slice(0, Math.max(1, requestedCount));

  if (botsToSpawn.length === 0) {
    console.log(`Semua nama di room ${roomCode} sudah terisi.`);
    return;
  }

  console.log(`[sim:bots] Menghubungkan ${botsToSpawn.length} bot ke room ${roomCode} (${serverUrl})...`);

  const activeSockets: Socket[] = [];

  for (const player of botsToSpawn) {
    const socket = ioClient(serverUrl, { transports: ['websocket'], reconnection: true });
    activeSockets.push(socket);

    const actedRounds = new Set<string>();
    const actedSuitKeys = new Set<string>();
    const actedAnjingPhases = new Set<string>();

    const handleState = (state: RoomStateDTO) => {
      // SI PALING auto-vote
      if (state.gameType === 'SI_PALING' && state.status === 'IN_PROGRESS' && state.activeRound) {
        const round = state.activeRound;
        if (round.status === 'VOTING' && !actedRounds.has(round.id)) {
          actedRounds.add(round.id);
          const delayMs = 900 + Math.floor(Math.random() * 5000);
          setTimeout(() => {
            const target = randomPick(state.players);
            void emitAck(socket, SOCKET_EVENTS.VOTE_SUBMIT, {
              roundId: round.id,
              targetPlayerId: target.id,
            });
          }, delayMs);
        }
      }

      // GAME ANJING auto-play
      if (state.gameType === 'GAME_ANJING' && state.status === 'IN_PROGRESS' && state.anjing?.activeRound) {
        const r = state.anjing.activeRound;
        const phaseKey = `${r.id}_${r.status}_${r.suitAttempt}`;

        if (r.status === 'WRITING_QUESTION' && r.askerPlayerId === player.id && !actedAnjingPhases.has(phaseKey)) {
          actedAnjingPhases.add(phaseKey);
          setTimeout(() => {
            const others = state.players.filter((p) => p.id !== player.id);
            const answerer = randomPick(others);
            void emitAck(socket, SOCKET_EVENTS.ANJING_SUBMIT_QUESTION, {
              roundId: r.id,
              questionText: randomPick(FUNNY_QUESTIONS),
              answererPlayerId: answerer.id,
            });
          }, 1200);
        } else if (r.status === 'WAITING_ANSWER' && r.answererPlayerId === player.id && !actedAnjingPhases.has(phaseKey)) {
          actedAnjingPhases.add(phaseKey);
          setTimeout(() => {
            const target = randomPick(state.players);
            void emitAck(socket, SOCKET_EVENTS.ANJING_SUBMIT_ANSWER, {
              roundId: r.id,
              targetPlayerId: target.id,
            });
          }, 1200);
        } else if (r.status === 'CHALLENGE_OPEN') {
          const isAsker = r.askerPlayerId === player.id;
          const isAnswerer = r.answererPlayerId === player.id;
          if (!isAsker && !isAnswerer && !actedAnjingPhases.has(`${phaseKey}_req`) && Math.random() < 0.22) {
            actedAnjingPhases.add(`${phaseKey}_req`);
            setTimeout(() => {
              void emitAck(socket, SOCKET_EVENTS.ANJING_REQUEST_CHALLENGE, { roundId: r.id });
            }, 900 + Math.floor(Math.random() * 1400));
          } else if (isAsker && !actedAnjingPhases.has(`${phaseKey}_decide`)) {
            actedAnjingPhases.add(`${phaseKey}_decide`);
            setTimeout(async () => {
              const latestRes = await fetch(`${serverUrl}/api/rooms/${encodeURIComponent(roomCode)}`);
              const latest = (await latestRes.json()) as RoomStateDTO;
              const pending = latest.anjing?.activeRound?.challenges.filter((c) => c.status === 'PENDING') ?? [];
              const chosen = pending.length > 0 && Math.random() < 0.7 ? pending[0].requesterPlayerId : null;
              await emitAck(socket, SOCKET_EVENTS.ANJING_DECIDE_CHALLENGER, {
                roundId: r.id,
                challengerPlayerId: chosen,
              });
            }, 3200);
          }
        } else if (r.status === 'SUIT_DUEL') {
          const isFighter = r.challengerPlayerId === player.id || r.answererPlayerId === player.id;
          const suitKey = `${r.id}_${r.suitAttempt}`;
          if (isFighter && !actedSuitKeys.has(suitKey)) {
            actedSuitKeys.add(suitKey);
            setTimeout(() => {
              void emitAck(socket, SOCKET_EVENTS.ANJING_SUBMIT_SUIT, {
                roundId: r.id,
                choice: randomPick(SUIT_CHOICES),
              });
            }, 1000 + Math.floor(Math.random() * 1200));
          }
        }
      }
    };

    socket.on('connect', async () => {
      const joinAck = await emitAck<{ state: RoomStateDTO }>(socket, SOCKET_EVENTS.ROOM_JOIN, {
        role: 'player',
        roomCode,
        playerId: player.id,
      });
      if (joinAck.ok && joinAck.data?.state) {
        console.log(`  + Bot joined: ${player.name}`);
        handleState(joinAck.data.state);
      }
    });

    socket.on(SOCKET_EVENTS.ROOM_STATE, handleState);
    socket.on(SOCKET_EVENTS.GAME_ROUND_START, handleState);
  }

  console.log('[sim:bots] Bot aktif! Tekan Ctrl+C untuk memutuskan semua bot.');

  process.on('SIGINT', () => {
    console.log('\n[sim:bots] Memutuskan semua bot...');
    for (const s of activeSockets) s.disconnect();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error('[sim:bots] Error:', err);
  process.exit(1);
});
