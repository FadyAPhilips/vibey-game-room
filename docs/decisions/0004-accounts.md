# 0004: Accounts

**Status:** Accepted, 2026-12-24

## Decision

Use Better Auth with two login methods: Discord, and email with password. Accounts and sessions live in our own Postgres database.

## Consequences

- Password resets and email verification need an email-sending service. Locally, those emails are printed to the server log. We choose a provider before the first online release.
- One person may use both methods, so we need a way to link them to a single account. Signing in with Discord never links to an existing email account automatically, because an unverified address does not prove it is the same person. Linking will be an action for signed-in players.
- We need a Discord application, with its secret kept out of the repo.
