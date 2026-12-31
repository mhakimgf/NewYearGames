import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db';

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyToken(token: string, expectedHash: string | null | undefined): boolean {
  if (!token || !expectedHash) return false;
  const actualHash = hashToken(token);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function verifyRoomHostToken(roomCode: string, hostToken: string | undefined): Promise<boolean> {
  if (!hostToken) return false;
  const room = await prisma.room.findUnique({
    where: { code: roomCode.trim().toUpperCase() },
    select: { hostTokenHash: true },
  });
  if (!room) return false;
  return verifyToken(hostToken, room.hostTokenHash);
}

export async function requireHostAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const codeParam = (req.params.code ?? req.body?.roomCode ?? req.query?.roomCode) as string | undefined;
  const hostToken = req.header('x-host-token');

  if (!codeParam) {
    res.status(400).json({ error: 'Kode room wajib disertakan' });
    return;
  }

  if (!hostToken) {
    res.status(401).json({ error: 'Token host diperlukan' });
    return;
  }

  const room = await prisma.room.findUnique({
    where: { code: codeParam.trim().toUpperCase() },
    select: { id: true, code: true, hostTokenHash: true },
  });

  if (!room) {
    res.status(404).json({ error: 'Room tidak ditemukan' });
    return;
  }

  if (!verifyToken(hostToken, room.hostTokenHash)) {
    res.status(403).json({ error: 'Token host tidak valid' });
    return;
  }

  next();
}
