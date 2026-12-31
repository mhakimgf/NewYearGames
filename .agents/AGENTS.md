# Project Agent Instructions (`NewYearGames`)

## Project Overview
- Repository: `NewYearGames` (SI PALING & GAME ANJING - New Year Arcade 2027)
- Browser-based real-time multiplayer party gaming platform for 24 participants on smartphones, controlled by a host dashboard and shown on a shared projector/TV display.
- Includes two full multiplayer games sharing the same 24-player room/QR session:
  1. `SI_PALING`: Anonymous 20-second social voting + SI PALING AWARDS 2027.
  2. `GAME_ANJING`: Secret question + public answer + Challenger/Asker Suit duel + next-asker rotation + least-asker tracker.
- Planned target deployment is the user's Ubuntu `homelab`.

## Tech Stack
- Monorepo: npm workspaces (`apps/*`, `packages/*`), TypeScript `5.7`, Node.js `v22`
- Frontend (`apps/web`): Next.js `15` (App Router, `output: 'standalone'`), React `19`, Tailwind CSS `3`, `socket.io-client`, `qrcode`, `lucide-react`
- Backend (`apps/server`): Express `4`, Socket.IO `4`, Zod, `helmet`, `express-rate-limit`
- Database (`prisma/`): PostgreSQL `18` + Prisma ORM `6`
- Shared packages: `@sipaling/config` (`packages/config`), `@sipaling/shared` (`packages/shared`)
- Deployment: `docker-compose.yml`, `apps/server/Dockerfile`, `apps/web/Dockerfile`, `nginx/default.conf` (binds `127.0.0.1:3090:80`)

## Repository Map
- `AGENTS.md` - Brief root pointer directing agents to `.agents/`.
- `.agents/` - Agent docs, memory, skills, read-only references, and outputs (see `.agents/README.md`).
- `packages/config/` - Default 24 participant names, 8 question categories, voting duration (`20s`), and arcade color palette.
- `packages/shared/` - Shared TypeScript DTOs, Zod validation schemas, and Socket.IO event constants (`SI_PALING` + `GAME_ANJING`).
- `prisma/` - `schema.prisma`, migrations, and idempotent `seed.ts` (40 Indonesian questions).
- `apps/server/` - Express REST API (`src/api/`), Socket.IO handlers (`src/socket/`), game engines (`src/engine/gameEngine.ts`, `src/engine/anjingEngine.ts`, `src/engine/timerManager.ts`), game rules (`src/games/siPaling.ts`, `src/games/gameAnjing.ts`), awards (`src/scoring/`), services (`src/services/`), and verification scripts (`src/scripts/verify-core.ts`, `verify-24players.ts`, `verify-anjing.ts`).
- `apps/web/` - Next.js App Router pages (`/`, `/join`, `/lobby`, `/game`, `/display`, `/host`), `lib/` (`api.ts`, `socket.ts`, `storage.ts`, `sfx.ts`), and `components/` (including `components/anjing/`).

## Build, Test, and Lint Commands
- Install dependencies: `npm install`
- Build shared packages: `npm run build:packages`
- Run backend dev server: `npm run dev:server`
- Run frontend dev server: `npm run dev:web`
- Build all workspaces: `npm run build`
- Typecheck all workspaces: `npm run typecheck`
- Generate Prisma client: `npm run db:generate`
- Run Prisma migrations: `npm run db:migrate`
- Seed 40 default questions: `npm run db:seed`
- Verify SI PALING core E2E: `npm run verify:core`
- Verify SI PALING 24-player load & ties: `npm run verify:24`
- Verify Game Anjing E2E: `npm run verify:anjing`

## Coding Conventions
- Never use em dashes (`\u2014`) in UI copy, metadata, or docs; use `-`, `:`, `|`, or `,`.
- Wrap any Next.js client page using `useSearchParams()` inside `<Suspense>`.
- Never expose `voterPlayerId`, `hostTokenHash`, or `sessionTokenHash` in any REST or Socket.IO payload.
- In Game Anjing, never expose `questionText` to non-Asker/Answerer clients until `status === 'ENDED_REVEALED'`.
- Always derive server-authoritative countdowns from `endsAt` + `serverNow` rather than trusting client clocks.

## Guardrails
- **Do not edit `.agents/ref/`** - treat everything in `.agents/ref/` as read-only reference material.
- **Write outputs to `.agents/output/`** - keep agent-generated drafts, logs, and reports out of application source directories.
- **Keep `.agents/MEMORY.md` concise and factual** - record only verified facts and gotchas.
- **Do not modify application source code** unless explicitly asked.
- **Do not invent commands or paths** - verify against actual files before documenting or running them.
