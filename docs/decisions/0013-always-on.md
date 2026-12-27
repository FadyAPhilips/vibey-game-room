# 0013: The online server is always on

**Status:** Accepted, 2026-12-27. Replaces the auto-stop part of [0003](0003-hosting.md).

## Context

We planned to stop the server while nobody plays, to save money. Fly.io's Free plan now covers $5 of usage a month, and our server costs $3.69 running all month.

## Decision

Keep one 512 MB server in Virginia (`iad`) running all the time, next to the Neon database.

## Consequences

- Turn timers keep running, and nobody waits for the server to start.
- Idle tabs cost nothing extra, so we do not need to disconnect them.
- There must only ever be one server, because who is in a room is kept in its memory. A release therefore interrupts connections for a few seconds.
- Login limits are also kept in memory, so a release resets them.
