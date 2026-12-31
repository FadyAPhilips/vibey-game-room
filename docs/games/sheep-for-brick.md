# Sheep for Brick

Our own version of the classic island trading and building game, with the familiar resources and development cards. We use our own name, artwork and wording, never the original's.

**Players:** 2 to 8, depending on the map
**Status:** the core game is playable with 2 to 4 players on the regular map, and 5 or 6 on the expanded map. The host can choose the points to win and the house rules. The turn timer works too. Players can also draw their own maps, for up to 8 players

## Goal and end of game

The first player to reach the target on their own turn wins at once. The target is 10 points, and the host can choose another from 5 to 15. There is no overall time limit.

| Points | For                                                            |
| ------ | -------------------------------------------------------------- |
| 1      | Each settlement                                                |
| 2      | Each city                                                      |
| 1      | Each victory point card, kept secret until it wins the game    |
| 2      | Longest road: 5 or more connected roads, more than anyone else |
| 2      | Largest army: 3 or more knights played, more than anyone else  |

- The first player to qualify for longest road or largest army keeps it until someone beats them. A tie is not enough.
- An opponent's settlement breaks a road that runs through it. If the holder no longer has the longest road, it goes to the player who does. If several tie, nobody holds it until one leads.

## Maps

The host picks a map in the room. The map sets how many people can join.

| Map      | Players | Land hexes | Status |
| -------- | ------- | ---------- | ------ |
| Regular  | 2 to 4  | 19         | Done   |
| Expanded | 5 to 6  | 30         | Done   |
| Lake     | 2 to 4  | 22         | Done   |
| Islands  | 2 to 4  | 22         | Done   |
| Custom   | 2 to 8  | Up to 99   | Done   |

|                    | Regular                                   | Expanded                                    |
| ------------------ | ----------------------------------------- | ------------------------------------------- |
| Wood, sheep, wheat | 4 hexes each                              | 6 hexes each                                |
| Brick, ore         | 3 hexes each                              | 5 hexes each                                |
| Desert             | 1                                         | 2                                           |
| Number tokens      | 18: one each of 2 and 12, two of the rest | 28: two each of 2 and 12, three of the rest |
| Ports              | 4 any (3:1), 1 per resource (2:1)         | 5 any, 2 sheep, 1 per other resource        |
| Resource cards     | 19 of each                                | 24 of each                                  |
| Development cards  | 25                                        | 34                                          |

Lake and Islands have 5 wheat, 4 each of the other resources and 1 desert. Their ports and cards match the regular map.

There is no 7 token. A map is data: its hexes, tokens, ports and player limits. The rules read whichever map they are given, so custom maps need no new rules.

On all the built-in maps, hexes, tokens and ports are shuffled for every game. A 6 or 8 is never placed next to another 6 or 8.

### Water and islands

- Any shape works, with lakes, bays and separate islands.
- Nobody can cross water. To use an island, place one of your starting settlements there and expand from it. Ships may come later, with the other expansions.
- Settlements must be two steps apart even where only water lies between them.
- Ports face the open sea, never a lake.

### Custom maps

Players make their own maps in an editor in the browser.

- The maker draws land, desert and water on a canvas of 11 by 9 hexes, and sets the smallest and largest number of players, from 2 to 8.
- The maker can also fix the resource or number of any hex, and put ports anywhere on the coast. Everything they leave open is shuffled for each game.
- Fixed pieces count towards what a map of that size usually has, so the shuffled ones even it out.
- A shuffled 6 or 8 stays away from the fixed ones where possible. The maker may put fixed ones side by side.
- Every port needs its own corners and its own piece of water. The maker can choose to have only the fixed ports.
- A map can be saved unfinished, but only played once it passes these checks:
  - There is room for every player's two starting settlements, wherever the others are placed.
  - All five resources appear.
- The maker can copy a map, to try a variation.
- A player can copy the exact map of any match they were in, from the end screen or their match history. Every hex, number and port is then fixed. After chaos mode, the numbers are where they ended up.
- Maps are private to their maker until used or shared with a link ([0022](../decisions/0022-sharing.md)). A host can pick any finished map they made, and everyone in the room can see it before starting.
- The room keeps its own copy of the map, so editing or deleting it changes nothing there. To use a newer version, the host picks the map again.
- The number of each resource hex, token and port follows the size of the map, in the same proportions as the built-in maps.
- Card counts follow the number of players the map allows:

| Largest number of players | Resource cards | Development cards                                                                             |
| ------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| 2 to 4                    | 19 of each     | 25                                                                                            |
| 5 or 6                    | 24 of each     | 34                                                                                            |
| 7 or 8                    | 29 of each     | 43: the expanded deck plus 6 knights and 1 each of road building, year of plenty and monopoly |

## Setup

1. Seats are shuffled, and each player gets a colour, 15 roads, 5 settlements and 4 cities.
2. In turn order, each player places a settlement and a road touching it. Then everyone does it again in reverse order.
3. Each player receives one resource for every land hex around their second settlement.
4. The robber starts on the desert. With two deserts, it starts on one chosen at random. On a custom map without a desert, or in full fog, it starts off the board.

Settlements must always be at least two edges apart, including during setup.

## Turn order and actions

1. **Roll.** Every hex with that number gives 1 resource to each settlement on it and 2 to each city, unless the robber is there.
2. **Trade and build,** in any order and as often as you can afford.
3. **End the turn.**

If the bank cannot give everyone what they are owed of a resource, nobody gets that resource. If only one player is owed it, they get what is left.

### Building

| Build            | Cost                              | Where                                           |
| ---------------- | --------------------------------- | ----------------------------------------------- |
| Road             | 1 wood, 1 brick                   | Next to your road, settlement or city           |
| Settlement       | 1 wood, 1 brick, 1 sheep, 1 wheat | On your road, two edges from any other building |
| City             | 2 wheat, 3 ore                    | Replaces one of your settlements                |
| Development card | 1 sheep, 1 wheat, 1 ore           | Drawn from a shuffled deck                      |

You cannot build a road past an opponent's settlement or city.

### Trading

- **With the bank:** 4 of one resource for 1 of another, or 3:1 or 2:1 if you have a building on that port.
- **With players:** only the player whose turn it is can trade, and always as one side of the deal. They make an offer, and the others accept, decline or suggest a change. They then choose whom to trade with. With 2 players there is no choice to make, so accepting completes the trade.
- Up to 3 offers can be open at once. They don't get in the way of anything else, and close when the turn ends. An offer also closes once its maker can't pay it any more.
- An offer can't ask for more of something than all the other players hold together. That gives nothing away, because everyone can see what is left in the bank.
- An offer cannot be edited. The others can change their answer or take it back for as long as the offer is open. An answer goes by itself once that player can't pay any more.
- If someone changes their suggestion right before it is agreed to, the trade doesn't happen, so nobody gets something they didn't see.
- Any player can block trades with another, and allow them again, at any time during the match. Neither then sees the other's offers. Whoever makes an offer sees who is blocked, so they don't wait for them.
- Both sides must give something, and not the same resource. Development cards cannot be traded.

### Rolling a 7

1. Everyone with more resource cards than the limit discards half, rounded down. The host sets the limit from 5 to 20, and it is usually 7. They choose at the same time. Catch-up tokens are counted separately, against the same limit.
2. The player who rolled moves the robber to another land hex, which stops producing.
3. They steal one random resource card from a player with a building on that hex.

### Development cards

| Card           | Regular | Expanded | Effect                                                  |
| -------------- | ------- | -------- | ------------------------------------------------------- |
| Knight         | 14      | 20       | Move the robber and steal, as with a 7. Nobody discards |
| Victory point  | 5       | 5        | 1 point                                                 |
| Road building  | 2       | 3        | Place 2 roads for free                                  |
| Year of plenty | 2       | 3        | Take any 2 resources from the bank                      |
| Monopoly       | 2       | 3        | Name a resource; everyone gives you all they have of it |

You may play one per turn, before or after rolling, but not on the turn you bought it. Victory point cards are never played: they count by themselves.

### Custom development cards

Off by default. The host switches them on, and then chooses which ones are in the deck. 3 to 5 kinds at a time works best.

| Card             | Usual number | Effect                                                                                                                                           |
| ---------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Deny Development | 4            | When another player plays a development card, cancel it                                                                                          |
| Personal Roll    | 4            | After your roll, roll again. Only you get what it gives. Blocked hexes stay blocked, and a 7 is rolled again                                     |
| Card Thief       | 2            | Take a random development card from a player. It may be a victory point. Only you two know which it was                                          |
| Demolitionist    | 2            | Remove an opponent's road at the end of a line, or turn an opponent's city back into a settlement. Nothing is refunded, and settlements are safe |
| Loaded Dice      | 2            | Instead of rolling, choose the total, from 2 to 12 but not 7                                                                                     |
| Festival         | 2            | Choose a hex that isn't blocked. It pays everyone beside it right away                                                                           |
| Tax Collector    | 2            | Everyone with more resource cards than you gives you a random one                                                                                |
| Surveyor         | 2            | Swap the numbers of two hexes. A 6 may end up beside an 8                                                                                        |
| Merchant Fleet   | 2            | Trade 2:1 with the bank for the rest of the turn. Tokens keep their usual rate                                                                   |
| Spy              | 2            | See the resource cards of a player and take one you choose                                                                                       |
| Masquerade       | 2            | Swap all your resource cards with another player, even if you have none. Tokens stay where they are                                              |

- **Denying:** if Deny Development is in the deck, everyone has 5 seconds to answer each card that is played. It goes ahead sooner once everyone who holds development cards lets it. If nobody else holds any, there is no wait. A denied card does nothing and goes back into the deck at a random place. A denied knight doesn't count towards the largest army. It was still that player's one card for the turn. A Deny Development can't be denied, and playing it doesn't use up the one card of your own turn.
- A stolen card can't be played on the turn it was stolen, like one that was just bought.
- A card can't be played when there is nothing to use it on.
- With the Demolitionist, a city can only become a settlement if its owner has a settlement piece left. Hexes that were discovered in the fog stay visible.
- With the Surveyor, both hexes must have numbers that everyone can see, and the numbers must be different.
- A festival on the Merchant's hex lets everyone there choose their cards.

### The deck

- Knights and victory points keep the share of the deck they have on that map, rounded down. Adding custom cards also adds knights and victory points. For example, the first four custom cards on the regular map make a deck of 75: 42 knights, 15 victory points, 6 other original cards and 12 custom cards.
- Larger maps have more of each custom card, like the other cards: 3 instead of 2 on the expanded map.
- Under "Advanced", the host can set the exact number of every card, including the original ones. Knights and victory points then stay as they were set, until the host makes them automatic again.
- The host can save a deck under a name and use it in any room. Only the deck is saved, not the other options. A saved deck has the same numbers on every map. Changes can be saved into the same deck, in the room or on the page with all their decks, where decks can also be renamed, copied and shared with a link.
- Everyone in the room sees how many of each card there are, and can look it up during the match.

### Out of turn

Players act outside their own turn to discard after a 7, to choose cards from the Merchant, to deny a development card and to answer trade offers. There is no extra building round in larger games, so the turn timer is the way to keep waits short.

### Turn timer

Off by default. The host can choose 30 seconds, 1 minute, 2 minutes or 5 minutes.

- The turn's time starts after rolling. When it runs out, the turn ends.
- Actions add time to the turn, up to 2 minutes in total. Building, buying a development card and completing a trade each add 20 seconds, and playing a development card adds 40. Only offering a trade adds nothing.
- Placing takes one turn's time for each settlement and its road. The very first player gets a minute more, because nobody gave them time to look at the map.
- Rolling has its own 10 seconds, after which the server rolls and the turn starts.
- Discarding, choosing cards, moving a piece and placing free roads have their own 30 seconds, and do not use up the turn's time. After that the server chooses at random, and the turn goes on.
- Placing a first settlement and its road takes the same time as a turn. After that they are placed at random.
- The 5 seconds to deny a card also run without a turn timer. The turn's time waits for them.
- The timer stops while the game is paused. If the server restarts, the countdown goes back to what it was after the last move.

## Hidden information

| Everyone sees                                                               | Only the owner sees                       |
| --------------------------------------------------------------------------- | ----------------------------------------- |
| The board, buildings and robber                                             | Which resources they hold                 |
| How many resource and development cards each player holds                   | Which development cards they hold         |
| Played knights, longest road and points on the board                        | Their total including victory point cards |
| How many development cards are left; how many of each resource the bank has |                                           |

- Only the two players involved see which card was stolen, by the robber, a Card Thief, a Spy or a Tax Collector.
- Nobody sees the order of the development deck, or of the dice deck if fairer dice is on.
- The game log shows what each player gained from rolls and trades, because everyone could see it happen. It uses pictures, and only things no picture explains well are written out. Screen readers get sentences.
- Each player's panel, and their name wherever it appears, has the color of their pieces.
- A banner announces the longest road, the largest army and robberies, one after another, without blocking anything. The stolen card flies from the victim to the thief, or into the sea for the Rogue. Only those two see which card a player stole.
- The end of a match shows how often each number was rolled, and each player's cards from rolls, trades, thefts and cards missed because of a blocked hex.

## House rules

Every house rule is a switch the host sets before starting. All are off by default.

| Rule                        | Always on or lobby option | Added in version |
| --------------------------- | ------------------------- | ---------------- |
| Points to win               | Lobby option              | 1                |
| Turn timer                  | Lobby option              | 1                |
| Gentle start                | Lobby option              | 1                |
| Fairer dice                 | Lobby option              | 1                |
| Protect the trailing player | Lobby option              | 1                |
| Catch-up tokens             | Lobby option              | 1                |
| Fog of war                  | Lobby option              | 6                |
| Chaos mode                  | Lobby option              | 6                |
| The Rogue                   | Lobby option              | 6                |
| The Merchant                | Lobby option              | 6                |
| King of the hill            | Lobby option              | 6                |
| Vote on the map             | Lobby option              | 13               |
| Move a starting road        | Lobby option              | 13               |
| Custom development cards    | Lobby option              | 12               |

More ideas from the group will be added here.

- **Gentle start:** until everyone has had two turns, a 7 does nothing and knights cannot be played.
- **Fairer dice:** instead of rolling, turn over a card from a shuffled deck of the 36 two-dice results. Reshuffle all 36 when 6 are left, so the last ones cannot be counted.
- **Protect the trailing player:** the robber cannot move to a hex touching a player who shows 2 points or fewer. Secret victory points are ignored, so the rule never gives them away. If no hex is allowed, the robber stays where it is and nobody is robbed.
- **Catch-up tokens:** a roll other than 7 that gives you nothing earns 1 token. A token is a blank resource: it can only be traded. The bank takes 4 for any resource, or 3 if you have a 3:1 port; 2:1 ports don't help. Players can also trade tokens with each other, alone or together with cards. Tokens can't be used to build. They aren't cards, so they can't be stolen and don't count together with cards on a 7. They are counted separately: whoever has more tokens than the card limit loses half of them, rounded down. A roll that would have paid you if your hex weren't blocked gives no token. Everyone can see how many tokens each player has.
- **Fog of war:** hexes and their numbers are hidden until a road or building touches one of their corners. Then they are clear for everyone. The light version hides only the numbers. Ports are always visible. In full fog the robber starts off the board, because it would give away the desert. It may move to a hidden hex, which stays hidden. The whole map is shown when the game ends.
- **Chaos mode:** after every roll, including a 7, the roll pays out and then all the numbers are shuffled. This includes the numbers fixed on a custom map. A 6 or 8 still never lands beside another if it can be helped.
- **The Rogue:** a second robber that nobody controls. It hops to a random hex, which stops producing, and a random player with a building beside it loses a random card to the bank. If nobody there has cards, nobody loses one. A knight can also move it, instead of the robber, and then it takes a card in the same way. Whoever played the knight gets nothing. The host picks when it moves: on every 7, each time everyone has had a turn, or on every roll. It starts off the board. A roll pays out before the Rogue moves, so everyone can see beforehand what is blocked. On a 7 it takes its card before anyone discards. It never joins the robber. It waits during a gentle start, and leaves protected trailing players alone.
- **The Merchant:** a knight can move the Merchant to any other hex, instead of moving the robber and stealing. When the Merchant's hex pays, everyone there chooses which resources they get: 1 for a settlement, 2 for a city. It starts on the desert, or off the board in full fog or without a desert. A 7 never moves it. The robber and the Rogue still block its hex. The knight counts towards the largest army either way. Players choose at the same time, from what the bank has. If it runs out, whoever chose first got the last cards.
- **Vote on the map:** before anyone builds, everyone votes to keep the map or to get a new one. More than half must want a new one, so with two players both must. Then the map and the player order are shuffled, and everyone votes again. There is no limit. With the turn timer a vote lasts 30 seconds, and whoever didn't vote doesn't mind the map.
- **Move a starting road:** once everyone has placed, each player in turn may move one of their two roads to another side of the same settlement. Hexes the road had discovered stay clear.
- **King of the hill:** reaching the target isn't enough. The player must still have it, with more points than anyone else, when their next turn starts. A tie means the game goes on. Reaching the target makes a player king, and shows their secret points to everyone. So does reaching it with a tie. If rivals tie with or beat the king when the round is over, their secret points are shown too. Points that were shown once stay visible, but victory point cards bought later are secret again. If someone else reaches the target on their own turn with more points than the king, they become king and need a full round of their own. Other secret points count when the round is over, but don't stop anyone from becoming king.

On a custom map, everyone in the room can look up what its maker fixed, even in fog.

## What the engine needs first

- Options the host sets in the room, checked on the server and saved with the match (done)
- A player limit that depends on the chosen map, up to 8 (done)
- A timer that runs on the server and carries on correctly after a pause or restart
- A game log, with entries that only some players can see (done, as part of this game)

Offers, discards and hidden cards already fit the engine, because several players can act at once and each is sent only their own view.

## Order of work

1. Board, setup, rolling, building and bank trades on the regular map (done)
2. Trading between players (done)
3. Robber, development cards, longest road and largest army: the first complete game (done)
4. Lobby options: points to win and house rules (done)
5. Turn timer (done)
6. Expanded map (done)
7. Map editor: draw, save and play (done)
8. Map editor: fix resources, numbers and ports in place (done)

## Open questions

- What should it look like? The resources are the familiar ones, but the artwork and player colours are ours to design.
