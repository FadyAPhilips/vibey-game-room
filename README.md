# Vibey Game Room

Play our own versions of board games online, with our house rules. Pick a game from the launcher, open a room, and share the invite link.

**Status:** accounts, rooms and online tic-tac-toe work locally, and games can be paused and resumed later. The core of Sheep for Brick, our first full game, is playable with 2 to 4 players. Moja, a card game for 2 to 10, Trix, a trick-taking game for 4, and Dibs, a property card game for 2 to 10, are playable too.

## Run it on your computer

You need [Node 24 or newer](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), with Docker running.

```sh
npm install
npm run setup       # creates .env
npm run db:up       # starts the database
npm run db:migrate  # creates or updates its tables
npm run dev
```

Open http://localhost:5173 and create an account. The link to confirm your email is printed in the terminal. Accounts exist only in your local database.

After pulling changes, run `npm install` and `npm run db:migrate` again.

### Discord login (optional)

The button appears once it is set up:

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications).
2. Under OAuth2, add the redirect `http://localhost:5173/api/auth/callback/discord`.
3. Copy the client ID and secret into `.env`, then restart `npm run dev`.

Never commit `.env`.

## Before you open a pull request

| Command                | What it does                                                       |
| ---------------------- | ------------------------------------------------------------------ |
| `npm run fix`          | Formats the code and fixes simple problems                         |
| `npm run check`        | Reports formatting and lint problems                               |
| `npm run typecheck`    | Checks types                                                       |
| `npm test`             | Runs the tests; needs the database running                         |
| `npm run test:browser` | Plays the game as two people in Chrome; needs the database running |
| `npm run build`        | Builds the web app                                                 |

GitHub runs the same checks on every pull request. If you change `apps/server/src/db/schema.ts`, run `npm run db:generate` and commit the new migration.

## Documentation

- [Roadmap and tasks](docs/roadmap.md)
- [Releases](docs/releases.md): how the online version is set up and updated
- [Decisions](docs/decisions/README.md): what we chose and why
- [Game spec template](docs/games/TEMPLATE.md): copy this to start a new game
