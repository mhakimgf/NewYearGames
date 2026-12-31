# Project Agent Instructions (`NewYearGames`)

## Project Overview
- Repository: `NewYearGames` (SI PALING - New Year Arcade 2027)
- Browser-based real-time multiplayer social voting party game for 24 participants on smartphones, controlled by a host dashboard and shown on a shared projector/TV display.
- Current milestone: Phase 1 (Foundation) & Phase 2 (Core Game) implemented and verified locally; planned target deployment is the user's Ubuntu `homelab`.

## Tech Stack
- Monorepo: npm workspaces (`apps/*`, `packages/*`), TypeScript `5.7`, Node.js `v22`
- Frontend (`apps/web`): Next.js `15` (App Router, `output: 'standalone'`), React `19`, Tailwind CSS `3`, `socket.io-client`, `qrcode`, `lucide-react`
- Backend (`apps/server`): Express `4`, Socket.IO `4`, Zod, `helmet`, `express-rate-limit`
- Database (`prisma/`): PostgreSQL `18` + Prisma ORM `6`
- Shared packages: `@sipaling/config` (`packages/config`), `@sipaling/shared` (`packages/shared`)

## Repository Map
- `AGENTS.md` - Brief root pointer directing agents to `.agents/`.
- `.agents/` - Agent docs, memory, skills, read-only references, and outputs (see `.agents/README.md`).
- `packages/config/` - Default 24 participant names, 8 question categories, voting duration (`20s`), and arcade color palette.
- `packages/shared/` - Shared TypeScript DTOs, Zod validation schemas, and Socket.IO event constants.
- `prisma/` - `schema.prisma`, migrations, and idempotent `seed.ts` (40 Indonesian questions).
- `apps/server/` - Express REST API (`src/api/`), Socket.IO handlers (`src/socket/`), server-authoritative game engine & timers (`src/engine/`), SI PALING rules (`src/games/`), awards calculation (`src/scoring/`), auth/room/question services (`src/services/`), and verification script (`src/scripts/verify-core.ts`).
- `apps/web/` - Next.js App Router pages (`/`, `/join`, `/lobby`, `/game`, `/display`, `/host`), `lib/` API/Socket/storage helpers, and `components/`.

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
- Run end-to-end Socket.IO + DB verification: `npm run verify:core`

## Coding Conventions
- Never use em dashes (`\u2014`) in UI copy, metadata, or docs; use `-`, `:`, `|`, or `,`.
- Wrap any Next.js client page using `useSearchParams()` inside `<Suspense>`.
- Never expose `voterPlayerId`, `hostTokenHash`, or `sessionTokenHash` in any REST or Socket.IO payload.
- Always derive server-authoritative countdowns from `endsAt` + `serverNow` rather than trusting client clocks.

## Guardrails
- **Do not edit `.agents/ref/`** - treat everything in `.agents/ref/` as read-only reference material.
- **Write outputs to `.agents/output/`** - keep agent-generated drafts, logs, and reports out of application source directories.
- **Keep `.agents/MEMORY.md` concise and factual** - record only verified facts and gotchas.
- **Do not modify application source code** unless explicitly asked.
- **Do not invent commands or paths** - verify against actual files before documenting or running them.
