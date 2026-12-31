# SI PALING & GAME ANJING - New Year Arcade 2027

Real-time multiplayer party gaming platform for 24 participants on smartphones, controlled by a Host Dashboard and shown on a shared Main Display / Projector.

## Games Included

1. **SI PALING**:
   - Anonymous 20-second social voting across 40+ seeded Indonesian questions in 8 categories (`Receh`, `Kebiasaan`, `Percintaan`, `Masa Depan`, `Sosial`, `Chaos`, `Personality`, `Random`).
   - Server-authoritative countdown timer, live vote progress, tie support, retro arcade SFX, confetti, and **SI PALING AWARDS 2027**.
2. **GAME ANJING**:
   - Player A writes a secret question pointing to one person in the room and picks Player B to answer.
   - Only A and B see the question; everyone else sees only B's chosen answer.
   - Any other player can challenge B to Suit (with A's approval), or A duels B directly in Rock-Paper-Scissors (`BATU`, `GUNTING`, `KERTAS`).
   - If B wins, the question stays secret forever; if A/Challenger wins, the question is revealed to everyone!
   - Player B automatically becomes the next round's question maker, with a live tracker showing who has asked the fewest questions.

## Tech Stack
- **Monorepo:** npm workspaces (`apps/*`, `packages/*`), TypeScript 5.7, Node.js 22
- **Frontend (`apps/web`):** Next.js 15 (App Router, `output: 'standalone'`), React 19, Tailwind CSS 3, Socket.IO Client, QRCode, Lucide Icons, Web Audio SFX, Canvas Confetti
- **Backend (`apps/server`):** Express 4, Socket.IO 4, Zod, Helmet, Express Rate Limit
- **Database (`prisma`):** PostgreSQL + Prisma ORM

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
   - Landing Hub: `http://localhost:3000`
   - Host Dashboard: `http://localhost:3000/host`
   - Main Display / Projector: `http://localhost:3000/display`
   - Player Join (LAN): `http://<YOUR-LAN-IP>:3000/join`

## Verification & Testing

- Typecheck all workspaces: `npm run typecheck`
- Build all workspaces: `npm run build`
- SI PALING core E2E test: `npm run verify:core`
- SI PALING 24-player simultaneous load & tie test: `npm run verify:24`
- Game Anjing privacy, challenger, suit & rotation test: `npm run verify:anjing`

## Docker & Homelab / VPS Deployment

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD`.
2. Build and start the stack:
   ```bash
   docker compose up -d --build
   ```
3. Nginx exposes the unified app (Next.js + `/api/` + `/socket.io/` WebSocket proxy) on `127.0.0.1:3090`.
4. Point your reverse proxy or Cloudflare Tunnel ingress to `http://127.0.0.1:3090`.
