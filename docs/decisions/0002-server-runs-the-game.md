# 0002: The server runs every game

**Status:** Accepted, 2026-12-24

## Context

We considered having one player host the session on their own computer, with everyone else joining them. We also want several sessions at once and players beyond our own group.

## Decision

A central server runs every game. "Host" is a role in a room: the host picks the game, sets options, invites or removes players, and starts the match. If the host leaves, the role passes to another player.

The server validates every move, makes all random rolls and shuffles, and sends each player only what they are allowed to see. It saves the game after every move.

## Why not host on a player's computer?

- Friends usually could not connect without router changes or a tunnel or relay service.
- The game stops when the host's computer sleeps, disconnects or closes the app.
- The host's computer holds every hand and the deck order, so the host could look.
- Accounts, invites and match history would still need a central service.

## Consequences

- We pay for a server, but it can sleep when nobody is playing (see [0003](0003-hosting.md)).
- Games survive a disconnected host or a server restart.
- The server is an ordinary Node app, so a group could still run its own copy later.
