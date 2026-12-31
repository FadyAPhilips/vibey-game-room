import { readdirSync, readFileSync } from 'node:fs';
import { type Game, SPECTATOR } from '@vibey/engine';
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

/**
 * Parts that every player sees differently, and that spectators get a version of. The game's own
 * tests must check that nothing hidden is in there.
 */
const OWN_VERSION: Record<string, string[]> = {
  'sheep-for-brick': ['log', 'players', 'rates', 'others'],
};
/** Such as no cards, or a list of moves without any. */
const isEmpty = (value: unknown): boolean =>
  typeof value === 'object' && value !== null ? Object.values(value).every(isEmpty) : !value;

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

test.each(games.filter((game) => game.spectators))(
  '$name hides from spectators what players hide',
  (game) => {
    const states = saved.filter((match) => match.game === game && match.version === game.version);
    for (const state of states.flatMap(({ start, playing }) => [start, playing])) {
      const viewOf = (seat: number) => game.viewFor(state, seat) as Record<string, unknown>;
      const isPublic = (field: string, value: unknown) =>
        [0, 1].every((seat) => JSON.stringify(viewOf(seat)[field]) === JSON.stringify(value));
      const other = Object.entries(viewOf(SPECTATOR))
        .filter(([field, value]) => !isPublic(field, value) && !isEmpty(value))
        .map(([field]) => field);
      expect(OWN_VERSION[game.id] ?? []).toEqual(expect.arrayContaining(other));
    }
  },
);
