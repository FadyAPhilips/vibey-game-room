# 0008: How matches work

**Status:** Accepted, 2026-12-24

## Decision

- A room plays one match at a time. The host starts it once there are enough players, and can start another when it ends.
- Seats are shuffled at the start of each match, so the same person does not always go first.
- Nobody can join while a match is being played, and the room is not listed as open.
- If a player leaves or is removed, the match ends without a winner, unless the game can carry on ([0015](0015-leaving-a-match.md)). Closing the tab does not end it.
- Moves are ordinary web requests, like the room actions in [0007](0007-rooms.md). Each one locks the room, loads the match from Postgres, checks the move, and saves the result. Nothing about a match is kept in memory.
- Each player is sent only their own view. People outside the match see only that one is being played.
- Rules know players by seat number, never by account, and make every random choice through the `Random` they are given.

## Consequences

- Reloading the page, reconnecting and restarting the server all continue the match without special handling.
- Saved state must be plain JSON.
- Each match records the version of the rules it started with. When the rules have moved on, the game converts the state as it is loaded (`upgrade` in `@vibey/engine`), and the next move saves it, as [0006](0006-pausing-games.md) requires. After increasing a game's version, run `node games/catalog/test/save-games.ts`. It keeps a match for the tests, which check that matches from every released version still load.
- Games have no lobby options yet. The first game that needs them should add them to the saved match. (Added in [0009](0009-game-options.md).)
- Ending the match when someone leaves is the simple answer for now. Longer games may need a way to replace a player instead. (Changed in [0015](0015-leaving-a-match.md).)
