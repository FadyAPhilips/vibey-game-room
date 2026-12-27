# 0016: Players can upload a profile picture

**Status:** Accepted, 2026-12-27. Extends [0012](0012-profile-pictures.md), and the animals stay.

## Context

Players want to use a picture of their own. Uploads need a place to be stored, limits, and care with what a file can hold.

## Decision

- The browser cuts the middle out of the photo and makes it a JPEG of 256 by 256. This leaves out what cameras add, such as where the photo was taken.
- The server accepts only a JPEG of exactly that size, up to 100 KB, and 10 uploads every 10 minutes. It stores the photo in the database, with one for each player.
- The account's `image` field holds `photo:` and the photo's id. Any other address in it is ignored, so a picture can't load anything from another site.
- Every upload gets a new id that can't be guessed, so browsers can keep a photo for good. Only signed-in players can load one.

## Consequences

- Photos are small, so the database is enough. Thousands of players would call for separate file storage.
- Nobody checks what is in a photo. A way to report or remove one is needed before strangers play here.
- Photos from Discord are still not used.
