import http from 'node:http';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { Server } from 'socket.io';
import { apiRouter } from './api';
import { prisma } from './db';
import { gameEngine } from './engine/gameEngine';
import { env } from './env';
import { registerSocketHandlers } from './socket';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Generous per-IP limit so 24 smartphones sharing one party Wi-Fi NAT never get throttled
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Terlalu banyak permintaan, coba beberapa detik lagi.' },
      skip: (req) => req.method === 'GET' && req.path.endsWith('/avatar'),
    })
  );

  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  registerSocketHandlers(io);
  await gameEngine.recoverActiveTimersOnBoot();

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`SI PALING server listening on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async () => {
    console.log('Shutting down SI PALING server...');
    io.close();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
