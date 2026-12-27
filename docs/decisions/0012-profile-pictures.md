# 0012: Profile pictures

**Status:** Accepted, 2026-12-26

## Context

Boards show a picture beside each player's name. Uploaded photos would need somewhere to store them, limits on size and type, and a way to deal with offensive ones.

## Decision

- Players choose one of the animals drawn for the site, in `packages/avatars`. Until they do, they get one that depends on their account, so it stays the same.
- The account's existing `image` field holds the name of the animal. Anything else in it, such as the photo address Discord gives, counts as not having chosen.
- The server sends every player's animal with the room. Changing it updates the rooms that player has open.
- Games receive the pictures by seat, and can draw them with a ring in the player's color.

## Consequences

- Two players can have the same animal. The ring and the name tell them apart.
- An animal can't be renamed or removed without changing the accounts that use it.
- Uploads can be added later in the same field.
