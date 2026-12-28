# 0007: How rooms work

**Status:** Accepted, 2026-12-24

## Decision

- A room is private by default: only people with its link can find it. The host can make it public, which lists it in the game's menu while someone is in it and it has space.
- Closing the tab does not leave the room. The player shows as "Away" and keeps their place until they leave or are removed.
- If the host leaves, the role passes at once to the longest-standing player who is present. If the host is only away, it passes after one minute.
- A removed player cannot rejoin with the same link.
- The room closes when the last player leaves.
- Actions such as joining are ordinary web requests. The live connection only sends updates, and opens only on the room page.

## Consequences

- Rooms and their players are stored in Postgres, so they survive a server restart.
- Who is present is held in the server's memory, so this design assumes one server (see [0003](0003-hosting.md)).
- Rooms where nobody clicked "Leave" are cleaned up later ([0018](0018-room-cleanup.md)).
