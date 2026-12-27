# Releases

Every push to `main` that passes the checks is released to https://vibey-game-room.fly.dev by the `release` job in [checks.yml](../.github/workflows/checks.yml). It updates the database first, then replaces the server. Players lose their connection for a few seconds, and their games carry on.

Until the secrets below exist, the job does nothing.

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
- For Discord login, add the redirect `https://vibey-game-room.fly.dev/api/auth/callback/discord` in the Discord portal, and set `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` as secrets of the Fly.io app.
