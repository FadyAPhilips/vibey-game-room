# 0025: Signing in to Crowns of Aldrion with an account

**Status:** Accepted, 2027-01-02.

## Context

Crowns of Aldrion is a separate game with its own repository, server and database. Its players should not need another account. Sites on fly.dev cannot share a sign-in cookie.

## Decision

- Crowns has a "Continue with Vibey Game Room" button, which uses OAuth 2 with a code and PKCE, like Discord login here.
- This site answers in three short routes, for that one site and its one address. Crowns only learns a player's id, name, email and whether the email is verified.
- Better Auth's own OAuth provider was considered. It adds 7 tables and about 35 routes, for letting any number of sites in.
- There is no question to agree to, because both sites belong to the same person.

## Consequences

- It is off until `CROWNS_SECRET` exists, so nothing changes here before that.
- Codes and tokens live in memory for a minute and work once. This needs a single server ([0013](0013-always-on.md)). After a restart, people click the button again.
- If this site is down, nobody new can sign in to Crowns. Whoever is signed in there can go on playing.
- A third site would be the moment to look at Better Auth's provider again.
