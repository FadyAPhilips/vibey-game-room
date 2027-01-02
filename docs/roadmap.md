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
- [x] Create the Discord application and test Discord login
- [x] Discord login opens the account with the same verified email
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
- [x] Pause a game, list paused games, and resume them ([0006](decisions/0006-pausing-games.md))
- [x] Load a game saved by an older version, with a saved match of each released version in the tests
- [x] Keep the two-player browser check in the repo with Playwright
- [x] Automated tests using a small dummy game: 10 players and hidden information

## 5. First online release

- [x] Package the site and release it from GitHub ([releases](releases.md))
- [x] First release to Fly.io and Neon
- [x] Email verification, password reset and stronger passwords ([0014](decisions/0014-verified-emails.md))
- [x] Send emails from the online version, with Gmail for now
- [x] Clean up abandoned rooms ([0018](decisions/0018-room-cleanup.md))
- [x] Rate limits on login and room creation
- [x] Limits that keep the site free ([0019](decisions/0019-cost-limits.md))
- [ ] Database backups, before friends start playing regularly

## 6. First full game: Sheep for Brick

The rules are in the [spec](games/sheep-for-brick.md).

- [x] Choose our own name: Sheep for Brick
- [x] Agree the lines marked as proposed in the spec
- [x] Custom development cards, and decks that the host can change and save
- [x] Board, setup, rolling, building and bank trades on the regular map

### A. Finish the core rules

- [x] Trading between players, including 2-player games
- [x] Robber, and discarding on a 7
- [x] Development cards
- [x] Longest road and largest army

### B. Game setup screen

- [x] The host sets options in the room, and everyone sees them before the start
- [x] Points to win
- [x] House rules as switches: gentle start, fairer dice, protect the trailing player, catch-up tokens
- [x] Turn timer

### C. Custom maps

- [x] Choose a map on the setup screen, with a preview
- [x] The map sets how many players can join, up to 8, with four more player colours
- [x] Expanded map for 5 to 6 players
- [x] Support any map shape, including lakes and separate islands
- [x] Two more maps: Lake and Islands

### D. Map editor

- [x] Draw land, desert and water, and set the number of players
- [x] Check that a map is playable before it can be used
- [x] Save, rename and delete your maps
- [x] Use your map in a room
- [x] Fix chosen resources, numbers and ports in place
- [x] Copy a map
- [x] Copy the map of a match you played
- [x] Share maps and decks with a link, and edit saved decks

### E. Graphics and animations

- [x] Choose a style: Storybook, where every hex is a small painted scene
- [x] Richer hexes, sea, pieces and cards
- [x] Animations for dice, cards from a roll, building and the robber
- [x] Show who won, then go back to the setup room to play again
- [x] Full-screen board, player cards, game log and a phone layout
- [x] Show your cards as a hand of cards
- [x] Profile pictures: a choice of twelve animals
- [x] Sounds, with a mute button

### F. More ways to play

- [x] Fog of war: hexes and their numbers are hidden until someone builds near them
- [x] Light fog of war: only the numbers are hidden
- [x] Chaos mode: the numbers are shuffled again after every roll
- [x] The Rogue: a second robber that moves by itself, on every 7, every round or every roll
- [x] The Merchant: a piece moved by knights that lets players choose what its hex gives
- [x] King of the hill: hold a clear lead for a full round to win
- [x] Zoom and move the map, and build by clicking on it
- [x] Vote for a new map and player order, and move a starting road
- [ ] Our own take on the classic expansions, such as ships between islands

## 7. Second game: Moja

The rules are in the [spec](games/moja.md).

- [x] Choose our own name and house rules
- [x] Agree the rules
- [x] Let a game say whose turn it is, separately from who may act
- [x] Rules and a plain board: the first playable version
- [x] Calling "Moja!" and catching
- [x] House rules: stacking, jump-in, sevens and zeros, draw until you can
- [x] Special cards, which the host can add to a game
- [x] Turn timer
- [x] Matches to points, where the fewest points win
- [x] Carry on when someone leaves ([0015](decisions/0015-leaving-a-match.md))
- [x] Artwork, animations and a phone layout
- [x] Card sounds

## 8. Playing together

Ideas that need fleshing out before anyone builds them, in the order they build on each other.

- [x] Spectators: anyone with the link can watch, unless the host turns it off, and sees only what is public ([0020](decisions/0020-spectators.md))
- [ ] Spectators in Moja ([draft, with questions to answer](games/moja-spectators.md))
- [x] A game log to write to each other in, for every game ([0023](decisions/0023-chat.md))
- [ ] Chat in the setup room
- [ ] Groups: people who always play together, with a scoreboard for each game and across all games
- [ ] Game nights: a tournament over several games, with points for each place
- [ ] Chips: earned by winning, never bought or cashed out, with a top-up for anyone who runs out
- [ ] Stake mode: everyone puts in chips, and the winner takes them
- [ ] Something to spend chips on, for looks only

- [x] Ready up before a match, in every game ([0021](decisions/0021-ready-up.md))
- [ ] Pass and play: several people on one device

## Feedback on Sheep for Brick

From players who are used to Colonist.

- [x] The Rogue takes from someone beside its hex, and the Merchant starts on the desert
- [x] The host chooses the card limit
- [x] Show the bank, the pieces left, and what others see of your points
- [x] Explain development cards on hover, with a bigger dice button and timer
- [x] Trading in one place: click your cards, several offers at once, and none of them block building
- [x] Answers to offers as ✓ or ✗ beside each player's picture
- [x] Block trades from a player
- [x] Icons instead of sentences in trading
- [x] Icons instead of sentences in the log
- [x] Clear player colors on their panel, and on their name in the log and trades
- [x] Announce the longest road and largest army, and show robberies, with sounds and animations
- [x] More stats at the end of a match, such as the dice rolled

## 9. More games

- [x] Trix ([spec](games/trix.md))
- [ ] Poker, once there are chips
- [x] Dibs, our own take on Monopoly Deal ([spec](games/dibs.md))

## 10. Bot players

A project of its own: a computer player that knows how to play each game well. It also lets one person test a game alone.

- [ ] Plan it: how bots join a room, take their turns, and see only what a player in their seat sees
- [ ] A bot for each game

## Later

- [x] Phone layout, upright and on its side
- [x] Profiles with stats and match history, friends and room invitations ([0016](decisions/0016-profiles-and-friends.md))
- [x] Profile pictures of the player's own ([0017](decisions/0017-uploaded-photos.md))
- [x] Version numbers and a changelog ([0024](decisions/0024-version-numbers.md))
- [ ] Handle bad profile pictures: report and remove them, before strangers can join
- [ ] Crop a profile picture while uploading it
- [ ] A web address of our own
