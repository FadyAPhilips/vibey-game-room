import { readdirSync, readFileSync } from 'node:fs';
import type { Game } from '@vibey/engine';
import { expect, test } from 'vitest';
import { games } from '../src/index.ts';
import { playOn } from './play.ts';
import { newMatch } from './save-games.ts';

const folder = new URL('saved/', import.meta.url);
const saved = readdirSync(folder).map((file) => {
  const [, id, version] = file.match(/^(.+)-(\d+)\.json$/) as string[];
  const game = games.find((found) => found.id === id) as Game;
  const { start, playing } = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
  return { file, game, version: Number(version), start, playing };
});

test.each(saved)('a match saved as $file can still be played', ({ game, version, playing }) => {
  const isOld = version < game.version;
  const state = isOld && game.upgrade ? game.upgrade(playing, version) : playing;
  expect(game.winners(state)).toBeNull();
  expect(game.active(state).length).toBeGreaterThan(0);

  const later = playOn(game, state, 60);
  expect(later).not.toEqual(state);
  // Every view must work, both when they come back and later on.
  for (const at of [state, later]) expect(() => game.viewFor(at, 0)).not.toThrow();
});

test.each(games)('$name has not changed what it saves without a new version', (game) => {
  const current = saved.find((match) => match.game === game && match.version === game.version);
  const help = `Run "node games/catalog/test/save-games.ts" to keep a match of ${game.name} ${game.version}.`;
  expect(current, help).toBeDefined();
  const changed = `Increase the version of ${game.name}, and add "upgrade" if older matches need it.`;
  const fields = (state: unknown) => Object.keys(state as object).sort();
  expect(fields(newMatch(game)), changed).toEqual(fields(current?.start));
});
