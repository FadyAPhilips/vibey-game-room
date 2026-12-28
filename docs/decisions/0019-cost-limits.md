# 0019: Limits that keep the site free

**Status:** Accepted, 2026-12-27

## Context

Anyone can reach the site, and it should never cost more than expected.

- **Fly.io** gives $5 of usage a month. The server takes $3.69 of it, which leaves about 65 GB of data to send. It has no spending limit, and going over means paying for the whole month.
- **Neon's** Free plan never charges. When its 100 compute-hours or 5 GB of data read are used up, the database stops until the next month.

## Decision

- **A monthly cap.** The server counts everything it sends, including to the database. After 40 GB (`MONTHLY_GB` in `fly.toml`) it answers every visitor with a short message until the next month, which starts at midnight UTC.
- **Limits for each address:** 600 requests a minute and 500 MB a day.
- **Queries stop after 30 seconds**, and so do transactions left open.
- **Forgotten matches pause.** With a turn timer, a match pauses when nobody has done anything for 4 missed turns per player. This also stops a game that is stuck, and lets the database sleep.
- **Less data for each move.** Updates to players are compressed, and a match is only read from the database when it changed there.
- **Rare cleaning.** Unused rooms are looked for once a day, as each look wakes the database for 5 minutes.

## Consequences

- A full game of Sheep for Brick with 4 players sends about 5 MB to them and 12 to 15 MB to the database, and reads 2 MB. The cap is therefore about 2,000 of those games a month.
- The count leaves out the overhead of encryption, which is why the cap is well below 65 GB. A crash forgets at most 5 MB.
- An attack from many addresses can close the site for the rest of the month. That is better than a bill. To open it again, raise `MONTHLY_GB` and release.
- Refusing visitors also sends a little, so this is not an absolute guarantee. Fly.io emails the owner when $1 or less of the $5 is left.
- About 400 hours of play a month use up Neon's compute-hours at its smallest size.

Sources: [Fly.io Free plan](https://fly.io/docs/about/free-plan), [Fly.io pricing](https://fly.io/docs/about/pricing), [Neon Free plan](https://neon.com/faqs/free-plan-limits-and-quotas)
