import type { QuestionCategory, QuestionDTO } from '@sipaling/shared';
import { prisma } from '../db';

export async function listQuestions(roomCode?: string, category?: QuestionCategory): Promise<QuestionDTO[]> {
  let roomId: string | null = null;
  if (roomCode) {
    const room = await prisma.room.findUnique({
      where: { code: roomCode.trim().toUpperCase() },
      select: { id: true },
    });
    roomId = room?.id ?? null;
  }

  const questions = await prisma.question.findMany({
    where: {
      isActive: true,
      ...(category ? { category } : {}),
      OR: roomId ? [{ isDefault: true }, { roomId }] : [{ isDefault: true }],
    },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  });

  return questions.map((q) => ({
    id: q.id,
    text: q.text,
    category: q.category as QuestionCategory,
    isDefault: q.isDefault,
    roomId: q.roomId,
  }));
}

export async function createQuestion(
  roomCode: string,
  text: string,
  category: QuestionCategory
): Promise<QuestionDTO> {
  const room = await prisma.room.findUnique({
    where: { code: roomCode.trim().toUpperCase() },
    select: { id: true },
  });
  if (!room) throw new Error('Room tidak ditemukan');

  const created = await prisma.question.create({
    data: {
      roomId: room.id,
      text: text.trim(),
      category,
      isDefault: false,
      isActive: true,
    },
  });

  return {
    id: created.id,
    text: created.text,
    category: created.category as QuestionCategory,
    isDefault: created.isDefault,
    roomId: created.roomId,
  };
}

export async function updateQuestion(
  id: string,
  roomCode: string,
  data: { text?: string; category?: QuestionCategory }
): Promise<QuestionDTO> {
  const room = await prisma.room.findUnique({
    where: { code: roomCode.trim().toUpperCase() },
    select: { id: true },
  });
  if (!room) throw new Error('Room tidak ditemukan');

  const existing = await prisma.question.findUnique({ where: { id } });
  if (!existing || !existing.isActive) throw new Error('Pertanyaan tidak ditemukan');
  if (existing.roomId && existing.roomId !== room.id) {
    throw new Error('Pertanyaan milik room lain');
  }

  const updated = await prisma.question.update({
    where: { id },
    data: {
      ...(data.text !== undefined ? { text: data.text.trim() } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
    },
  });

  return {
    id: updated.id,
    text: updated.text,
    category: updated.category as QuestionCategory,
    isDefault: updated.isDefault,
    roomId: updated.roomId,
  };
}

export async function deleteQuestion(id: string, roomCode: string): Promise<void> {
  const room = await prisma.room.findUnique({
    where: { code: roomCode.trim().toUpperCase() },
    select: { id: true },
  });
  if (!room) throw new Error('Room tidak ditemukan');

  const existing = await prisma.question.findUnique({ where: { id } });
  if (!existing || !existing.isActive) throw new Error('Pertanyaan tidak ditemukan');
  if (existing.roomId && existing.roomId !== room.id) {
    throw new Error('Pertanyaan milik room lain');
  }

  await prisma.question.update({
    where: { id },
    data: { isActive: false },
  });
}

export async function pickRandomUnusedQuestion(
  roomId: string,
  sessionId: string,
  category?: QuestionCategory
) {
  const usedRounds = await prisma.votingRound.findMany({
    where: { sessionId },
    select: { questionId: true },
  });
  const usedIds = new Set(usedRounds.map((r) => r.questionId));

  const allAvailable = await prisma.question.findMany({
    where: {
      isActive: true,
      ...(category ? { category } : {}),
      OR: [{ isDefault: true }, { roomId }],
    },
  });

  if (allAvailable.length === 0) {
    throw new Error('Tidak ada pertanyaan aktif tersedia');
  }

  const unused = allAvailable.filter((q) => !usedIds.has(q.id));
  const pool = unused.length > 0 ? unused : allAvailable;
  const index = Math.floor(Math.random() * pool.length);
  return pool[index];
}
