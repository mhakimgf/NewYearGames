import { Router } from 'express';
import { CreatePlayerSchema, GameTypeSchema, UpdatePlayerSchema } from '@sipaling/shared';
import { gameEngine } from '../engine/gameEngine';
import { requireHostAuth, verifyRoomHostToken } from '../services/auth';
import {
  addLobbyPlayer,
  createRoom,
  findPlayerByToken,
  getPlayerAvatar,
  getRoomState,
  releasePlayerClaim,
  removeLobbyPlayer,
  renameLobbyPlayer,
} from '../services/roomService';

export const roomsRouter = Router();

roomsRouter.post('/', async (req, res) => {
  try {
    let gameType: 'SI_PALING' | 'GAME_ANJING' = 'SI_PALING';
    if (req.body?.gameType !== undefined) {
      const parsed = GameTypeSchema.safeParse(req.body.gameType);
      if (!parsed.success) {
        res.status(400).json({ error: 'Mode game tidak valid' });
        return;
      }
      gameType = parsed.data;
    }
    const created = await createRoom(gameType);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat room' });
  }
});

roomsRouter.get('/:code', async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const playerToken = req.header('x-player-token');
    let viewerPlayerId: string | undefined;

    if (playerToken) {
      const matched = await findPlayerByToken(code, playerToken);
      viewerPlayerId = matched?.player.id;
    }

    const state = await getRoomState(code, viewerPlayerId);
    res.json(state);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Room tidak ditemukan';
    res.status(404).json({ error: message });
  }
});

roomsRouter.post('/:code/host/verify', async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const hostToken = (req.header('x-host-token') ?? req.body?.hostToken) as string | undefined;
    const valid = await verifyRoomHostToken(code, hostToken);
    if (!valid) {
      res.status(403).json({ valid: false, error: 'Token host tidak valid' });
      return;
    }
    const state = await getRoomState(code);
    res.json({ valid: true, state });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal verifikasi host' });
  }
});

roomsRouter.post('/:code/players', requireHostAuth, async (req, res) => {
  try {
    const parsed = CreatePlayerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Nama tidak valid' });
      return;
    }
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const player = await addLobbyPlayer(code, parsed.data.name);
    const state = await gameEngine.broadcastRoomState(code);
    res.status(201).json({ player, state });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah peserta' });
  }
});

roomsRouter.patch('/:code/players/:playerId', requireHostAuth, async (req, res) => {
  try {
    const parsed = UpdatePlayerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Nama tidak valid' });
      return;
    }
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const player = await renameLobbyPlayer(code, String(req.params.playerId ?? ''), parsed.data.name);
    const state = await gameEngine.broadcastRoomState(code);
    res.json({ player, state });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengubah nama peserta' });
  }
});

roomsRouter.delete('/:code/players/:playerId', requireHostAuth, async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    await removeLobbyPlayer(code, String(req.params.playerId ?? ''));
    const state = await gameEngine.broadcastRoomState(code);
    res.json({ ok: true, state });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus peserta' });
  }
});

roomsRouter.post('/:code/players/:playerId/release', requireHostAuth, async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    await releasePlayerClaim(code, String(req.params.playerId ?? ''));
    const state = await gameEngine.broadcastRoomState(code);
    res.json({ ok: true, state });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mereset sesi peserta' });
  }
});

roomsRouter.get('/:code/players/:playerId/avatar', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    const playerId = String(req.params.playerId ?? '');
    const avatar = await getPlayerAvatar(code, playerId);
    if (!avatar) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', avatar.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(avatar.buffer);
  } catch {
    res.status(404).end();
  }
});
