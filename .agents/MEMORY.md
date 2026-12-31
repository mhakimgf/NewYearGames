# Repository Memory

Concise, verified facts and gotchas for `NewYearGames`. Keep entries short and factual; remove stale entries when they no longer apply.

## Verified Facts
- As of 2026-12-31, Phase 1 (Foundation) and Phase 2 (Core Game) are implemented across `@sipaling/config`, `@sipaling/shared`, `@sipaling/server`, `@sipaling/web`, and `prisma/`.
- Database is PostgreSQL (`sipaling`), seeded with 40 active Indonesian default questions across 8 categories (`RECEH`, `KEBIASAAN`, `PERCINTAAN`, `MASA_DEPAN`, `SOSIAL`, `CHAOS`, `PERSONALITY`, `RANDOM`) and 24 default participants.
- `apps/web` sets `output: 'standalone'` and auto-resolves API/Socket URLs: uses `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_SOCKET_URL` if set, `http://<hostname>:4000` when served on port `3000`, or same-origin when behind Nginx/Cloudflare Tunnel.
- Planned target deployment is the user's Ubuntu `homelab` (Phase 5).

## Gotchas
- **Windows local PostgreSQL:** Docker is not installed on this Windows machine. PostgreSQL 18 binaries are at `C:\Program Files\PostgreSQL\18\bin\`; a local dev cluster lives in `.pgdata/` (gitignored) on port `5432` (`postgres` superuser, trust auth). Start locally with `"C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D .pgdata -l .pgdata\postgres.log start`.
- **PowerShell 5.1:** Never use `&&` or `||` in PowerShell commands; use `;` and check `$LASTEXITCODE`.
- **Express 5 `@types/express`:** `req.params.*` is typed as `string | string[]`; always coerce with `String(req.params.x ?? '')`.
- **Next.js 15 `useSearchParams()`:** Pages using `useSearchParams()` must wrap the inner component in `<Suspense>` for `next build` to succeed.
