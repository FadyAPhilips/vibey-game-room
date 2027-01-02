# Releases

Every push to `main` that passes the checks is released to https://vibey-game-room.fly.dev by the `release` job in [checks.yml](../.github/workflows/checks.yml). It updates the database first, then replaces the server. Players lose their connection for a few seconds, and their games carry on.

Until the secrets below exist, the job does nothing.

## Before each release

Add an entry at the top of [changelog.ts](../apps/web/src/changelog.ts) with the day of the release and the next version number, x.y.z ([0024](decisions/0024-version-numbers.md)):

- **x** goes up for a major release that changes the site drastically
- **y** goes up for new features
- **z** goes up when there are only small fixes

Write it for players. Leave out what they can't notice.

## Set up once

All of this works in a phone's browser.

1. **Fly.io:** choose your personal organization, then **Tokens**, and create an organization token. Copy all of it, including `FlyV1` and the space after it.
2. **Neon:** open the project, choose **Connect**, and copy the connection string.
3. **GitHub:** in the repository, open **Settings > Secrets and variables > Actions** and add two repository secrets:

   | Name            | Value                      |
   | --------------- | -------------------------- |
   | `FLY_API_TOKEN` | The Fly.io token           |
   | `DATABASE_URL`  | The Neon connection string |

4. **GitHub:** open **Actions**, choose the latest run on `main`, and re-run all jobs.

Never put these values in a file, a chat or an issue. The first release creates the Fly.io app and a secret for signing logins.

## Good to know

- App names are shared by everyone on Fly.io. To use another, change it in `fly.toml` (twice), `checks.yml` and here.
- To change the database, change `DATABASE_URL` on GitHub and re-run the latest run.
- To undo a release, revert the commit on `main`. Database updates are not undone.

## Optional secrets

Add these to GitHub like the others, then re-run the latest run on `main`. To remove one later, also delete it from the Fly.io app's secrets.

**Emails.** Without them, emails are not verified and passwords cannot be recovered.

| Name            | Value                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| `SMTP_HOST`     | The email service's SMTP server, which must accept secure mail on port 465 |
| `SMTP_USER`     | The username it gives you                                                  |
| `SMTP_PASSWORD` | The password or key it gives you                                           |
| `EMAIL_FROM`    | The address emails come from. Leave it out if it is the same as the user   |

**Discord login.**

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications).
2. Under OAuth2, add the redirect `https://vibey-game-room.fly.dev/api/auth/callback/discord`.
3. Add its client ID as `DISCORD_CLIENT_ID` and its client secret as `DISCORD_CLIENT_SECRET`.

**Signing in to Crowns of Aldrion.** Its "Continue with Vibey Game Room" button ([0025](decisions/0025-crowns-sign-in.md)) works once both repositories have the same secret:

1. Make a long random password, for example with a password manager.
2. Add it here as `CROWNS_SECRET`, and in the Crowns repository as `GAME_ROOM_CLIENT_SECRET`.
