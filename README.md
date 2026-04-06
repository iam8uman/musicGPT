# MusicGPT (simplified)

End-to-end demo: Next.js studio UI, JWT auth with refresh rotation, PostgreSQL (Prisma), Redis (rate limits, BullMQ, API cache, pub/sub), background worker, and Socket.io realtime.

## Quick start (Docker)

```bash
cp .env.example .env
# Optional: set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (each ≥32 chars) in .env
docker compose up --build
```

- **App**: http://localhost:3000 — register, then generate; worker picks up `PENDING` prompts on a short interval.
- **OpenAPI UI**: http://localhost:3000/docs
- **Realtime**: WebSocket server on port **3001** (configure `NEXT_PUBLIC_SOCKET_URL` for browsers if you change the host).

On first boot the `web` service runs `prisma migrate deploy` before `next start`.

## Local development (no Docker for Node)

Start Postgres and Redis (e.g. `docker compose up postgres redis -d`), then:

```bash
cp .env.example .env
# Point DATABASE_URL and REDIS_URL at your services; set JWT secrets (≥32 chars each)
npm install
npx prisma migrate dev
npm run dev
```

This runs **web** (3000), **worker**, and **realtime** (3001) together via `concurrently`.

## Monorepo layout

| Path | Role |
|------|------|
| `apps/web` | Next.js App Router, API routes, UI |
| `apps/worker` | BullMQ consumer + scheduler enqueue |
| `apps/realtime` | Socket.io + Redis subscriber → user rooms |
| `packages/shared` | Prisma singleton, Redis helpers, queue name, notifications, rate limit |
| `prisma/` | Schema and migrations |

## Tiers and limits

- **FREE**: lower generations per minute (Redis fixed window).
- **PAID**: higher limit and higher BullMQ job priority.

Update a user’s `tier` in the database to test PAID behavior.
