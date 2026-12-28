import { existsSync, writeFileSync } from 'node:fs';
import { type Game, readOptions } from '@vibey/engine';
import { games } from '../src/index.ts';
import { fixedRandom, playOn } from './play.ts';

// Keeps a match of every game as its current version saves it, for saved.test.ts. Run it after
// increasing a game's version: node games/catalog/test/save-games.ts

export const newMatch = (game: Game) => {
  const options = readOptions(game.options, {});
  // So that letting the time run out can play the match.
  if ('turnSeconds' in options) options.turnSeconds = 60;
  return game.setup(
    Math.max(game.minPlayers, Math.min(3, game.maxPlayers)),
    fixedRandom(7),
    options,
  );
};

export function saveGame(game: Game) {
  const file = new URL(`saved/${game.id}-${game.version}.json`, import.meta.url);
  if (existsSync(file)) return;
  const start = newMatch(game);
  const playing = playOn(game, start, game.id === 'sheep-for-brick' ? 40 : 4);
  if (game.winners(playing)) throw new Error(`${game.name} was already over.`);
  writeFileSync(file, `${JSON.stringify({ start, playing })}\n`);
  console.log(`Saved ${game.name}, version ${game.version}`);
}

if (import.meta.main) for (const game of games) saveGame(game);
