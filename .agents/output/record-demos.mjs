import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { io: ioClient } = require('socket.io-client');
const { PrismaClient } = require('@prisma/client');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const WEB_URL = 'http://127.0.0.1:3000';
const API_URL = 'http://127.0.0.1:4000';
const OUT_DIR = path.resolve('c:/Users/Lenovo/Desktop/NewYearGames/.agents/output');

const prisma = new PrismaClient();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function makeArcadeAvatarPngBuffer(r, g, b, size = 64) {
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const rowStart = y * (1 + size * 3);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = rowStart + 1 + x * 3;
      const isEye =
        ((nx >= 0.28 && nx <= 0.38) || (nx >= 0.62 && nx <= 0.72)) &&
        ny >= 0.31 &&
        ny <= 0.44;
      const isSmile = ny >= 0.62 && ny <= 0.71 && nx >= 0.29 && nx <= 0.71;
      const isInner = nx >= 0.18 && nx <= 0.82 && ny >= 0.18 && ny <= 0.82;
      const isBorder = nx < 0.06 || nx >= 0.94 || ny < 0.06 || ny >= 0.94;
      if (isBorder) {
        raw[idx] = 255;
        raw[idx + 1] = 230;
        raw[idx + 2] = 109;
      } else if (isEye || isSmile) {
        raw[idx] = 23;
        raw[idx + 1] = 21;
        raw[idx + 2] = 43;
      } else if (isInner) {
        raw[idx] = Math.min(255, r + 45);
        raw[idx + 1] = Math.min(255, g + 45);
        raw[idx + 2] = Math.min(255, b + 45);
      } else {
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const AVATAR_PALETTE = [
  [124, 58, 237],
  [14, 165, 233],
  [234, 88, 12],
  [225, 29, 72],
  [16, 185, 129],
  [192, 38, 211],
  [217, 119, 6],
  [8, 145, 178],
];

function makeTestAvatarDataUrl(index) {
  const [r, g, b] = AVATAR_PALETTE[index % AVATAR_PALETTE.length];
  return `data:image/png;base64,${makeArcadeAvatarPngBuffer(r, g, b).toString('base64')}`;
}

const AUDIO_HOOK_SCRIPT = () => {
  if (window.__audioHookInstalled) return;
  window.__audioHookInstalled = true;

  const OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
  const OrigAudio = window.Audio;
  const origConnect = AudioNode.prototype.connect;

  let sharedCtx = null;
  let origDest = null;
  let masterGain = null;
  let recDest = null;
  let recorder = null;
  let chunks = [];

  function ensureSharedCtx() {
    if (!sharedCtx && OrigAudioCtx) {
      sharedCtx = new OrigAudioCtx();
      origDest = sharedCtx.destination;
      masterGain = sharedCtx.createGain();
      masterGain.gain.value = 1.0;
      recDest = sharedCtx.createMediaStreamDestination();
      origConnect.call(masterGain, origDest);
      origConnect.call(masterGain, recDest);
    }
    return sharedCtx;
  }

  AudioNode.prototype.connect = function patchedConnect(dest, ...rest) {
    if (origDest && dest === origDest && this !== masterGain) {
      return origConnect.call(this, masterGain, ...rest);
    }
    return origConnect.call(this, dest, ...rest);
  };

  if (OrigAudioCtx) {
    const ProxyCtx = function () {
      return ensureSharedCtx();
    };
    ProxyCtx.prototype = OrigAudioCtx.prototype;
    window.AudioContext = ProxyCtx;
    if (window.webkitAudioContext) {
      window.webkitAudioContext = ProxyCtx;
    }
  }

  if (OrigAudio) {
    window.Audio = function PatchedAudio(src) {
      const el = new OrigAudio(src);
      el.crossOrigin = 'anonymous';
      try {
        const ctx = ensureSharedCtx();
        if (ctx) {
          const mediaSource = ctx.createMediaElementSource(el);
          origConnect.call(mediaSource, masterGain);
        }
      } catch {
        // Fallback if already attached
      }
      const origPlay = el.play.bind(el);
      el.play = () => {
        if (sharedCtx && sharedCtx.state === 'suspended') {
          void sharedCtx.resume().catch(() => undefined);
        }
        return origPlay();
      };
      return el;
    };
  }

  window.__startAudioRec = () => {
    const ctx = ensureSharedCtx();
    if (!ctx || !recDest) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    chunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    recorder = new MediaRecorder(recDest.stream, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.start(100);
    return true;
  };

  window.__stopAudioRec = () =>
    new Promise((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve('');
        return;
      }
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.readAsDataURL(blob);
      };
      recorder.stop();
    });
};

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.timeout(7000).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: err.message });
      else resolve(res ?? { ok: false, error: 'No ack' });
    });
  });
}

async function connectSocket() {
  const s = ioClient(API_URL, { transports: ['websocket'], reconnection: false });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Socket timeout')), 6000);
    s.on('connect', () => {
      clearTimeout(t);
      resolve();
    });
    s.on('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });
  return s;
}

async function createRoom(gameType) {
  const res = await fetch(`${API_URL}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameType }),
  });
  if (!res.ok) throw new Error(`Create room failed: ${res.status}`);
  return res.json();
}

function muxMp4(videoPath, audioBase64, offsetSec, outputMp4Path) {
  const audioPath = outputMp4Path.replace(/\.mp4$/, '_audio.webm');
  fs.writeFileSync(audioPath, Buffer.from(audioBase64, 'base64'));

  const safeOffset = Math.max(0, offsetSec).toFixed(3);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-ss',
      safeOffset,
      '-i',
      videoPath,
      '-i',
      audioPath,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      '-movflags',
      '+faststart',
      outputMp4Path,
    ],
    { stdio: 'pipe' }
  );

  fs.unlinkSync(audioPath);
  fs.unlinkSync(videoPath);
}

function verifyAudioLevel(mp4Path) {
  const { spawnSync } = require('node:child_process');
  const res = spawnSync('ffmpeg', ['-i', mp4Path, '-af', 'volumedetect', '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const text = `${res.stdout || ''}\n${res.stderr || ''}`;
  const match = text.match(/max_volume:\s*([-\d.]+)\s*dB/);
  const durMatch = text.match(/Duration:\s*(\d+:\d+:[\d.]+)/);
  return {
    maxVolumeDb: match ? Number.parseFloat(match[1]) : null,
    duration: durMatch ? durMatch[1] : 'unknown',
    bytes: fs.statSync(mp4Path).size,
  };
}

async function recordSiPalingDemo(browser, createdRooms) {
  console.log('[Demo 1] Recording SI PALING Display (1280x720)...');
  const created = await createRoom('SI_PALING');
  const code = created.code;
  createdRooms.push(code);

  const hostSock = await connectSocket();
  await emitAck(hostSock, 'room:join', { role: 'host', roomCode: code, hostToken: created.hostToken });

  const players = created.state.players;
  const botSockets = await Promise.all(players.map(() => connectSocket()));

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 720 } },
  });
  await context.addInitScript(AUDIO_HOOK_SCRIPT);
  const page = await context.newPage();
  const pageCreatedAt = Date.now();

  await page.goto(`${WEB_URL}/display?code=${code}`, { waitUntil: 'networkidle' });
  await page.click('body');
  const offsetSec = (Date.now() - pageCreatedAt) / 1000;
  await page.evaluate(() => window.__startAudioRec());

  await sleep(1600);

  // Join 24 bots in waves with crisp arcade avatars so lobby & leaderboard shine
  for (let i = 0; i < 24; i += 4) {
    await Promise.all(
      [0, 1, 2, 3].map((k) => {
        const idx = i + k;
        return emitAck(botSockets[idx], 'room:join', {
          role: 'player',
          roomCode: code,
          playerId: players[idx].id,
          avatarDataUrl: makeTestAvatarDataUrl(idx),
        });
      })
    );
    await sleep(320);
  }
  await sleep(1200);

  // Start Game -> Round 1 (6s timer, tied 8-8 + full 6-player leaderboard!)
  await emitAck(hostSock, 'game:start');
  await sleep(900);
  const r1 = await emitAck(hostSock, 'game:round_start', { durationSeconds: 6 });
  const r1Id = r1.data.activeRound.id;

  const r1Targets = [
    ...Array(8).fill(players[11].id),
    ...Array(8).fill(players[1].id),
    ...Array(4).fill(players[3].id),
    ...Array(2).fill(players[0].id),
    players[18].id,
    players[6].id,
  ];
  for (let i = 0; i < 24; i += 6) {
    await Promise.all(
      [0, 1, 2, 3, 4, 5].map((k) => {
        const idx = i + k;
        return emitAck(botSockets[idx], 'vote:submit', {
          roundId: r1Id,
          targetPlayerId: r1Targets[idx],
        });
      })
    );
    await sleep(600);
  }

  // Wait for final countdown ticks -> Phase 1 Giant Tied Winners -> Phase 2 Skewed-Right Chart
  await sleep(10000);

  // Round 2 (6s timer, clear Top-3 Podium: 10-6-4-2-1-1 -> Phase 1 + Phase 2!)
  const r2 = await emitAck(hostSock, 'game:round_start', { durationSeconds: 6 });
  const r2Id = r2.data.activeRound.id;
  await sleep(1200);
  const r2Targets = [
    ...Array(10).fill(players[11].id),
    ...Array(6).fill(players[18].id),
    ...Array(4).fill(players[3].id),
    ...Array(2).fill(players[1].id),
    players[0].id,
    players[6].id,
  ];
  await Promise.all(
    botSockets.map((s, idx) =>
      emitAck(s, 'vote:submit', {
        roundId: r2Id,
        targetPlayerId: r2Targets[idx],
      })
    )
  );
  await sleep(12500);

  // SI PALING AWARDS 2027
  await emitAck(hostSock, 'game:finish');
  await sleep(4200);

  const audioBase64 = await page.evaluate(() => window.__stopAudioRec());
  const videoPath = await page.video().path();
  await context.close();

  hostSock.disconnect();
  botSockets.forEach((s) => s.disconnect());

  const outMp4 = path.join(OUT_DIR, 'demo-sipaling.mp4');
  muxMp4(videoPath, audioBase64, offsetSec, outMp4);
  console.log('[Demo 1] Saved:', outMp4, verifyAudioLevel(outMp4));
}

async function recordGameAnjingDemo(browser, createdRooms) {
  console.log('[Demo 2] Recording GAME ANJING Display (1280x720)...');
  const created = await createRoom('GAME_ANJING');
  const code = created.code;
  createdRooms.push(code);

  const hostSock = await connectSocket();
  await emitAck(hostSock, 'room:join', { role: 'host', roomCode: code, hostToken: created.hostToken });

  const players = created.state.players; // A-Z: [0]=Aghni, [1]=Aji, [3]=Chika, [11]=Hakim, [18]=Ojan
  const pA = players[0]; // Aghni
  const pB = players[1]; // Aji
  const pC = players[3]; // Chika
  const pTarget1 = players[18]; // Ojan
  const pTarget2 = players[11]; // Hakim

  const botSockets = await Promise.all(players.slice(0, 8).map(() => connectSocket()));
  for (let i = 0; i < 8; i++) {
    await emitAck(botSockets[i], 'room:join', {
      role: 'player',
      roomCode: code,
      playerId: players[i].id,
      avatarDataUrl: makeTestAvatarDataUrl(i),
    });
  }

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 720 } },
  });
  await context.addInitScript(AUDIO_HOOK_SCRIPT);
  const page = await context.newPage();
  const pageCreatedAt = Date.now();

  await page.goto(`${WEB_URL}/display?code=${code}`, { waitUntil: 'networkidle' });
  await page.click('body');
  const offsetSec = (Date.now() - pageCreatedAt) / 1000;
  await page.evaluate(() => window.__startAudioRec());
  await sleep(1400);

  await emitAck(hostSock, 'game:start');
  await sleep(1200);

  // Round 1: Aghni -> Aji, Chika challenges, DRAW -> Aji wins (Secret Kept!)
  const r1 = await emitAck(hostSock, 'anjing:start_round', { askerPlayerId: pA.id });
  const r1Id = r1.data.anjing.activeRound.id;
  await sleep(1800);

  await emitAck(botSockets[0], 'anjing:submit_question', {
    roundId: r1Id,
    questionText: 'Siapa yang paling sering ngilang pas ditagih patungan?',
    answererPlayerId: pB.id,
  });
  await sleep(1800);

  await emitAck(botSockets[1], 'anjing:submit_answer', {
    roundId: r1Id,
    targetPlayerId: pTarget1.id,
  });
  await sleep(2200);

  // Chika requests challenge -> Aghni approves Chika
  await emitAck(botSockets[3], 'anjing:request_challenge', { roundId: r1Id });
  await sleep(1600);
  await emitAck(botSockets[0], 'anjing:decide_challenger', {
    roundId: r1Id,
    challengerPlayerId: pC.id,
  });
  await sleep(1800);

  // Suit Race-to-3: Draw (0-0) -> Chika wins (1-0) -> Aji wins (1-1) -> Aji wins (1-2 Match Point) -> Aji wins (1-3 Aji SELAMAT!)
  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r1Id, choice: 'BATU' });
  await sleep(450);
  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r1Id, choice: 'BATU' });
  await sleep(1100);

  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r1Id, choice: 'KERTAS' });
  await sleep(450);
  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r1Id, choice: 'BATU' });
  await sleep(1100);

  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r1Id, choice: 'GUNTING' });
  await sleep(450);
  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r1Id, choice: 'BATU' });
  await sleep(1100);

  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r1Id, choice: 'KERTAS' });
  await sleep(450);
  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r1Id, choice: 'GUNTING' });
  await sleep(1300);

  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r1Id, choice: 'BATU' });
  await sleep(450);
  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r1Id, choice: 'KERTAS' });
  await sleep(2800);

  // Round 2: Auto-rotation (Aji asks Chika), Race-to-3 (1-0 -> 1-1 -> 2-1 -> 3-1 TERBONGKAR!)
  const r2 = await emitAck(hostSock, 'anjing:next_round', {});
  const r2Id = r2.data.anjing.activeRound.id;
  await sleep(1400);

  await emitAck(botSockets[1], 'anjing:submit_question', {
    roundId: r2Id,
    questionText: 'Siapa yang paling sering bilang OTW padahal baru bangun?',
    answererPlayerId: pC.id,
  });
  await sleep(1400);

  await emitAck(botSockets[3], 'anjing:submit_answer', {
    roundId: r2Id,
    targetPlayerId: pTarget2.id,
  });
  await sleep(1500);

  await emitAck(botSockets[1], 'anjing:decide_challenger', {
    roundId: r2Id,
    challengerPlayerId: null,
  });
  await sleep(1300);

  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r2Id, choice: 'KERTAS' });
  await sleep(450);
  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r2Id, choice: 'BATU' });
  await sleep(1000);

  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r2Id, choice: 'GUNTING' });
  await sleep(450);
  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r2Id, choice: 'BATU' });
  await sleep(1000);

  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r2Id, choice: 'BATU' });
  await sleep(450);
  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r2Id, choice: 'GUNTING' });
  await sleep(1200);

  await emitAck(botSockets[1], 'anjing:submit_suit', { roundId: r2Id, choice: 'GUNTING' });
  await sleep(450);
  await emitAck(botSockets[3], 'anjing:submit_suit', { roundId: r2Id, choice: 'KERTAS' });
  await sleep(3400);

  const audioBase64 = await page.evaluate(() => window.__stopAudioRec());
  const videoPath = await page.video().path();
  await context.close();

  hostSock.disconnect();
  botSockets.forEach((s) => s.disconnect());

  const outMp4 = path.join(OUT_DIR, 'demo-game-anjing.mp4');
  muxMp4(videoPath, audioBase64, offsetSec, outMp4);
  console.log('[Demo 2] Saved:', outMp4, verifyAudioLevel(outMp4));
}

async function recordMobileHpDemo(browser, createdRooms) {
  console.log('[Demo 3] Recording Mobile HP Flow (390x844)...');
  const created = await createRoom('SI_PALING');
  const code = created.code;
  createdRooms.push(code);

  const hostSock = await connectSocket();
  await emitAck(hostSock, 'room:join', { role: 'host', roomCode: code, hostToken: created.hostToken });

  const players = created.state.players;
  const pHakim = players.find((p) => p.name === 'Hakim') || players[11];
  const pAghni = players[0];
  const pChika = players[3];

  const botList = players.filter((p) => p.id !== pHakim.id).slice(0, 8);
  const botSockets = await Promise.all(botList.map(() => connectSocket()));
  for (let i = 0; i < botList.length; i++) {
    await emitAck(botSockets[i], 'room:join', {
      role: 'player',
      roomCode: code,
      playerId: botList[i].id,
      avatarDataUrl: makeTestAvatarDataUrl(i + 2),
    });
  }

  const tmpAvatarPath = path.join(OUT_DIR, 'tmp-avatar.png');
  fs.writeFileSync(tmpAvatarPath, makeArcadeAvatarPngBuffer(225, 29, 72, 180));

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: OUT_DIR, size: { width: 390, height: 844 } },
  });
  await context.addInitScript(AUDIO_HOOK_SCRIPT);
  const page = await context.newPage();
  const pageCreatedAt = Date.now();

  // Start at /join?code=XXXX so SPA navigation keeps MediaRecorder alive across /join -> /lobby -> /game!
  await page.goto(`${WEB_URL}/join?code=${code}`, { waitUntil: 'networkidle' });
  await page.click('body');
  const offsetSec = (Date.now() - pageCreatedAt) / 1000;
  await page.evaluate(() => window.__startAudioRec());
  await sleep(1000);

  // Upload profile picture on /join, tap Hakim on 3-column mobile grid + tap sticky Gabung button
  await page.locator('input[type="file"]').setInputFiles(tmpAvatarPath);
  await sleep(700);
  await page.getByRole('button', { name: pHakim.name, exact: true }).click();
  await sleep(600);
  await page.getByRole('button', { name: /GABUNG SEBAGAI/i }).click();
  await page.waitForURL(/\/lobby/);
  await sleep(1200);

  // Host starts SI PALING -> auto-redirects to /game!
  await emitAck(hostSock, 'game:start');
  await page.waitForURL(/\/game/);
  await sleep(900);

  // Turn on compact mobile BGM briefly? Keep SFX crisp; or toggle BGM if desired — let's keep mobile SFX super clear and punchy!
  const r1 = await emitAck(hostSock, 'game:round_start', { durationSeconds: 6 });
  const r1Id = r1.data.activeRound.id;
  await sleep(900);

  // Hakim taps Aji on mobile 3-column grid and taps sticky KIRIM VOTE button
  await page.getByRole('button', { name: /Aji/i }).first().click();
  await sleep(500);
  await page.getByRole('button', { name: /KIRIM VOTE/i }).click();

  // Bots vote across 4 players so Hakim sees the mobile Top-3 Podium + Leaderboard!
  const mobileTargets = [
    pHakim.id,
    pHakim.id,
    pHakim.id,
    pHakim.id,
    pChika.id,
    pChika.id,
    pAghni.id,
    botList[1].id,
  ];
  await Promise.all(
    botSockets.map((s, idx) =>
      emitAck(s, 'vote:submit', { roundId: r1Id, targetPlayerId: mobileTargets[idx] })
    )
  );

  // Wait for auto-close + Phase 1 Winner Hero + Phase 2 Chart on mobile
  await sleep(12000);

  // Reset to lobby -> switch to GAME ANJING -> auto-transitions mobile straight to Dark Crimson Danger Mode!
  await emitAck(hostSock, 'host:reset_game');
  await page.waitForURL(/\/lobby/);
  await sleep(900);
  await emitAck(hostSock, 'game:set_mode', { gameType: 'GAME_ANJING' });
  await sleep(900);
  await emitAck(hostSock, 'game:start');
  await page.waitForURL(/\/game/);
  await sleep(800);

  // Round 1 Game Anjing: Aghni asks Chika, Chika answers, Hakim taps TANTANG CHIKA SUIT!, Aghni approves Hakim, Hakim picks KERTAS vs BATU -> TERBONGKAR!
  const aghniSock = botSockets[0];
  const chikaSock = botSockets[2]; // since Hakim is skipped, let's find Chika's exact bot socket
  const aghniIdx = botList.findIndex((p) => p.id === pAghni.id);
  const chikaIdx = botList.findIndex((p) => p.id === pChika.id);
  const sAghni = botSockets[aghniIdx >= 0 ? aghniIdx : 0];
  const sChika = botSockets[chikaIdx >= 0 ? chikaIdx : 1];
  void aghniSock;
  void chikaSock;

  const ar1 = await emitAck(hostSock, 'anjing:start_round', { askerPlayerId: pAghni.id });
  const ar1Id = ar1.data.anjing.activeRound.id;
  await sleep(1100);

  await emitAck(sAghni, 'anjing:submit_question', {
    roundId: ar1Id,
    questionText: 'Siapa yang paling gampang ketiduran di tempat umum?',
    answererPlayerId: pChika.id,
  });
  await sleep(1200);

  await emitAck(sChika, 'anjing:submit_answer', {
    roundId: ar1Id,
    targetPlayerId: pHakim.id,
  });
  await sleep(1500);

  // Hakim taps sticky red TANTANG CHIKA SUIT! button on mobile
  await page.getByRole('button', { name: /TANTANG .* SUIT!/i }).click();
  await sleep(1100);

  // Aghni approves Hakim as challenger
  await emitAck(sAghni, 'anjing:decide_challenger', {
    roundId: ar1Id,
    challengerPlayerId: pHakim.id,
  });
  await sleep(1400);

  // Hakim wins Race-to-3 across 3 clashes (1-0 -> 2-0 Match Point -> 3-0 TERBONGKAR!)
  await page.getByRole('button', { name: /KERTAS/i }).click();
  await sleep(500);
  await emitAck(sChika, 'anjing:submit_suit', { roundId: ar1Id, choice: 'BATU' });
  await sleep(900);

  await page.getByRole('button', { name: /BATU/i }).click();
  await sleep(500);
  await emitAck(sChika, 'anjing:submit_suit', { roundId: ar1Id, choice: 'GUNTING' });
  await sleep(900);

  await page.getByRole('button', { name: /GUNTING/i }).click();
  await sleep(500);
  await emitAck(sChika, 'anjing:submit_suit', { roundId: ar1Id, choice: 'KERTAS' });
  await sleep(3400);

  const audioBase64 = await page.evaluate(() => window.__stopAudioRec());
  const videoPath = await page.video().path();
  await context.close();

  hostSock.disconnect();
  botSockets.forEach((s) => s.disconnect());

  const outMp4 = path.join(OUT_DIR, 'demo-mobile-hp.mp4');
  muxMp4(videoPath, audioBase64, offsetSec, outMp4);
  if (fs.existsSync(tmpAvatarPath)) fs.unlinkSync(tmpAvatarPath);
  console.log('[Demo 3] Saved:', outMp4, verifyAudioLevel(outMp4));
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio=false'],
  });

  const createdRooms = [];
  const only = process.argv[2] || '';
  try {
    if (!only || only === '1') await recordSiPalingDemo(browser, createdRooms);
    if (!only || only === '2') await recordGameAnjingDemo(browser, createdRooms);
    if (!only || only === '3') await recordMobileHpDemo(browser, createdRooms);
    console.log('[record-demos] ALL 3 DEMOS RECORDED SUCCESSFULLY!');
  } finally {
    await browser.close();
    const strayAvatar = path.join(OUT_DIR, 'tmp-avatar.png');
    if (fs.existsSync(strayAvatar)) fs.unlinkSync(strayAvatar);
    if (createdRooms.length > 0) {
      await prisma.room.deleteMany({ where: { code: { in: createdRooms } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[record-demos] FAILED:', err);
  process.exit(1);
});
