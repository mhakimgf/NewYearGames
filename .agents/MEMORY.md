# Repository Memory

Concise, verified facts and gotchas for `NewYearGames`. Keep entries short and factual; remove stale entries when they no longer apply.

## Verified Facts
- Repository hosts two complete multiplayer party games (`SI_PALING` and `GAME_ANJING`) on GitHub at `https://github.com/mhakimgf/NewYearGames` (tagged `v1.0.0` for SI PALING standalone milestone, updated with Game Anjing in `v2.0.0`).
- Database is PostgreSQL (`sipaling`), seeded with 40 active Indonesian default questions across 8 categories and 24 default participants (sorted alphabetically A-Z in room state and grids).
- `apps/web` sets `output: 'standalone'` and auto-resolves API/Socket URLs: uses `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_SOCKET_URL` if set, `http://<hostname>:4000` when served on port `3000`, or same-origin when behind Nginx/Cloudflare Tunnel.
- Docker Compose (`nginx` -> `web` + `server` + `db`) exposes port `127.0.0.1:3090` to avoid homelab port conflicts (`22, 80, 445, 3080, 3773, 8080, 8097`).
- Background music lives at `apps/web/public/audio/bgm.mp3` (extracted from YouTube via `yt-dlp`) and is played via `BgmControl.tsx` (enabled by default on `/display`, opt-in on phones/host).
- Mobile UX conventions: use `text-base` (16px) on all inputs/textareas to avoid iOS Safari auto-zoom, `grid-cols-3` for 24-player mobile grids, `100dvh`, `.pb-safe` for sticky thumb-zone bottom bars, and `touch-action: manipulation`.

## Gotchas
- **Windows local PostgreSQL:** Docker is not installed on this Windows machine. PostgreSQL 18 binaries are at `C:\Program Files\PostgreSQL\18\bin\`; a local dev cluster lives in `.pgdata/` (gitignored) on port `5432` (`postgres` superuser, trust auth).
- **Windows Prisma generate lock:** Stop `dev:server` before running `npx prisma generate` / `migrate dev` so `query_engine-windows.dll.node` is not locked (`EPERM`).
- **PowerShell 5.1:** Never use `&&` or `||` in PowerShell commands; use `;` and check `$LASTEXITCODE`.
- **Express 5 `@types/express`:** `req.params.*` is typed as `string | string[]`; always coerce with `String(req.params.x ?? '')`.
- **Next.js 15 `useSearchParams()`:** Pages using `useSearchParams()` must wrap the inner component in `<Suspense>` for `next build` to succeed.
