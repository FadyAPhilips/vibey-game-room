# 0001: Stack and repo layout

**Status:** Accepted, 2026-12-24

## Context

A small team is building several turn-based games that share accounts, lobbies and online play. The first version is desktop only.

## Decision

- TypeScript throughout, in one repo using npm workspaces
- React and Vite for the web app; SVG for boards
- Node and Socket.IO for the server
- Postgres with Drizzle for data
- Vitest for rules tests, Playwright for multiplayer browser checks

```
apps/web          launcher, lobby, game screens
apps/server       accounts, rooms, live games
packages/engine   interface and helpers shared by all games
packages/protocol messages shared by the web app and server
games/<name>      one package per game: rules, UI, tests
games/catalog     list of every playable game
docs/             decisions, roadmap, game specs
```

## Alternatives considered

- **Next.js:** its server rendering adds little to an app behind a login.
- **Colyseus:** its state syncing suits real-time games more than turn-based ones.
- **boardgame.io:** a close fit, but still at version 0.50 and apparently little maintained.

## Consequences

Client and server share types and rules. We maintain our own small engine.
