# 0021: Everyone is ready before a match starts

**Status:** Accepted, 2026-12-28

## Context

The host could start a match while others were still reading the rules, or were away.

## Decision

- In every game, each player presses Ready. The host can start once everyone else has. Starting is how the host says they are ready.
- Changing a rule clears it for everyone, because they agreed to other rules. So does starting a match.
- The server checks this, not only the page.

## Consequences

- Someone who doesn't answer holds up the match, until the host removes them.
- A rematch needs everyone to be ready again.
