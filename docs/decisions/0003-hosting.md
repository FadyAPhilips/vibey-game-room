# 0003: Hosting

**Status:** Accepted, 2026-12-24. The server no longer stops when idle: see [0013](0013-always-on.md).

## Context

We do not want to pay for a server during development or while nobody is playing.

## Decision

1. **Development:** run everything locally, with Postgres in Docker. No hosting cost.
2. **Online playtests onward:** one small Fly.io machine, set to stop when idle and start on the next visit, with Neon's free plan for Postgres.

## Cost

Prices checked 2026-12-24. Check again before signing up.

| Item                                          | Price                                                        |
| --------------------------------------------- | ------------------------------------------------------------ |
| Fly.io, shared CPU, 512 MB, running all month | $3.69                                                        |
| Fly.io, shared CPU, 1 GB, running all month   | $6.70                                                        |
| Fly.io, while stopped                         | $0.15 per GB of root disk per month                          |
| Fly.io Free plan, with a card on file         | Covers the first $5 of usage each month                      |
| Neon Free plan                                | $0; 1 GB storage and 100 compute-hours per project per month |

The 512 MB machine should therefore cost us about $0 at first, and under $4 a month without the allowance. A custom domain would be extra.

## Alternatives considered

- **Railway Hobby:** $5 a month including $5 of usage. Simple, and our fallback.
- **Render Free:** sleeps after 15 minutes without traffic and takes about a minute to wake. Its free database expires after 30 days.

## Consequences

- The first visitor after a quiet period waits a few seconds.
- Fly.io's docs do not say whether an open but quiet WebSocket keeps a machine awake. We must test this before relying on auto-stop.
- Idle browser tabs should disconnect so they do not keep the server running.
- One machine is enough to start. Running several would need extra work to share rooms between them.

Sources: [Fly.io pricing](https://docs.fly.io/about/pricing), [Fly.io autostop](https://docs.fly.io/launch/autostop-autostart), [Neon pricing](https://neon.com/pricing), [Railway pricing](https://railway.com/pricing), [Render free tier](https://render.com/docs/free)
