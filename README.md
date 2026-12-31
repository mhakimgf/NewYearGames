# SI PALING - New Year Arcade 2027

Real-time multiplayer social voting party game built for 24 participants on smartphones, controlled by a Host Dashboard and shown on a shared Main Display / Projector.

## Tech Stack
- **Monorepo:** npm workspaces (`apps/*`, `packages/*`), TypeScript 5.7, Node.js 22
- **Frontend (`apps/web`):** Next.js 15 (App Router, `output: 'standalone'`), React 19, Tailwind CSS 3, Socket.IO Client, QRCode, Lucide Icons, Web Audio SFX, Canvas Confetti
- **Backend (`apps/server`):** Express 4, Socket.IO 4, Zod, Helmet, Express Rate Limit
- **Database (`prisma`):** PostgreSQL + Prisma ORM (40 seeded Indonesian questions across 8 categories, 24 default participants)

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and ensure PostgreSQL is running at `DATABASE_URL`.
2. Install dependencies and build shared packages:
   ```bash
   npm install
   npm run build:packages
   ```
3. Run Prisma migration & seed:
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
4. Start backend and frontend dev servers:
   ```bash
   npm run dev:server
   npm run dev:web
   ```
5. Open:
   - Host Dashboard: `http://localhost:3000/host`
   - Main Display / Projector: `http://localhost:3000/display`
   - Player Join (LAN): `http://<YOUR-LAN-IP>:3000/join`

## Verification & Testing

- Typecheck all workspaces: `npm run typecheck`
- Build all workspaces: `npm run build`
- Core game E2E verification (Socket.IO + PostgreSQL): `npm run verify:core`
- 24-player simultaneous load & tie verification: `npm run verify:24`

## Docker & Homelab / VPS Deployment

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD`.
2. Build and start the stack:
   ```bash
   docker compose up -d --build
   ```
3. Nginx exposes the unified app (Next.js + `/api/` + `/socket.io/` WebSocket proxy) on `127.0.0.1:3090`.
4. Point your reverse proxy or Cloudflare Tunnel ingress to `http://127.0.0.1:3090`.
