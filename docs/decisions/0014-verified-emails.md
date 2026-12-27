# 0014: Verified emails and stronger passwords

**Status:** Accepted, 2026-12-27. Completes [0004](0004-accounts.md).

## Context

Anyone could sign up with an address that isn't theirs, so we could not offer password recovery.

## Decision

- **Emails** must be confirmed before signing in with a password. Any email service works, as we send over SMTP. In development, emails are printed in the terminal.
- **Passwords** need at least 10 characters, may not contain the player's name or email, and may not be in a known data leak. We do not ask for symbols or capitals, which mostly lead to predictable passwords.
- **Discord** login opens the existing account with the same email, but only if both we and Discord have verified that address. A Discord account without a verified email is refused.

## Consequences

- If no email service is set up online, emails are not verified and passwords cannot be recovered. Otherwise nobody could get in.
- Accounts from before this change must confirm their email the next time they sign in.
- Checking for leaks sends the first 5 characters of the password's hash to Have I Been Pwned, never the password. If it cannot be reached, the password is accepted.
- Signing up with an address that has an account looks like any other sign-up, so nobody can test who plays here. The owner gets an email about it.
- One address gets at most 5 emails an hour.
