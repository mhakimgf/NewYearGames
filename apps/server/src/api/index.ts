import { Router } from 'express';
import { prisma } from '../db';
import { questionsRouter } from './questions';
import { roomsRouter } from './rooms';

export const apiRouter = Router();

apiRouter.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, service: 'si-paling-server', serverNow: Date.now() });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Database connection failed',
    });
  }
});

apiRouter.use('/rooms', roomsRouter);
apiRouter.use('/questions', questionsRouter);
