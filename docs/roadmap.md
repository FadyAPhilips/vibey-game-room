# Roadmap

Tick tasks as they are finished, and put your name beside anything you pick up.

## 1. Project setup

- [x] Confirm decisions 0002 and 0003
- [x] Create the workspaces, linting, formatting and tests
- [x] Run Postgres locally with Docker
- [x] Run checks on every pull request
- [x] Write setup instructions in the README

## 2. Accounts and launcher

- [x] Email and password login
- [ ] Create the Discord application and test Discord login (the code is in place)
- [ ] Let signed-in players link Discord to their account
- [x] Launcher page listing the available games

## 3. Rooms

- [x] Create, join and leave a room; invite links; public or private
- [x] Host controls, and passing the host role on
- [x] Several rooms running at once

## 4. Engine, proved with tic-tac-toe

- [x] Shared game interface
- [x] Moves checked on the server, with a separate view per player
- [x] Save after every move, and resume after a server restart
- [x] Reconnect to a game in progress
- [ ] Pause a game, list paused games, and resume them ([0006](decisions/0006-pausing-games.md))
- [ ] Load a game saved by an older version
- [ ] Keep the two-player browser check in the repo with Playwright
- [x] Automated tests using a small dummy game: 10 players and hidden information

## 5. First online release

- [ ] Test Fly.io auto-stop with quiet open connections
- [ ] Deploy to Fly.io and Neon
- [ ] Choose an email provider; add verification and password reset
- [ ] Disconnect idle tabs, so they do not keep the server awake
- [ ] Clean up abandoned rooms
- [ ] Rate limits on login and room creation; database backups

## 6. First full game: Catan-style

- [ ] Choose our own name and look
- [ ] Write the spec, including house rules and supported player counts
- [ ] Board and setup
- [ ] Turns, resources and building
- [ ] Trading
- [ ] Robber, development cards and scoring
- [ ] House rules

## Later

- [ ] Second game
- [ ] Friends list, match history, spectators, mobile layout
