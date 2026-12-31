import { createRandom, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import { CUSTOM_MAPS, type CustomMap, mapFrom } from '../src/custom.ts';
import { type DeckChoice, deckFrom, exactDeck } from '../src/deck.ts';
import { type State, sheepForBrick } from '../src/index.ts';
import { layOut } from '../src/map.ts';
import { MAPS } from '../src/maps.ts';

const random = createRandom((max) => Math.floor(Math.random() * max));
const optionsWith = (map: unknown) => ({
  ...readOptions(sheepForBrick.options),
  map: map as number,
});
const setUp = (map: unknown) => sheepForBrick.setup(2, random, optionsWith(map));
const copyOf = (state: State, map: unknown) =>
  CUSTOM_MAPS.parse(sheepForBrick.creationFrom?.(state, optionsWith(map))) as CustomMap;
const asCreation = (data: CustomMap) => ({ id: 'x', name: 'Copy', data, savedAt: '' });

/** Everything on the map, by how far it is from the first hex. */
function describe({ hexes, ports }: State) {
  const { edges, corners } = layOut(hexes);
  const [origin] = hexes;
  if (!origin) throw new Error('No hexes.');
  const x = 2 * origin.q + origin.r;
  const land = hexes.map(({ q, r, terrain, token }) =>
    [q - origin.q, r - origin.r, terrain, token].join(),
  );
  const harbours = ports.map(({ edge, resource }) => {
    const ends = (edges[edge]?.ends ?? []).map((end) => corners[end]);
    return [
      ...ends.map((end) => [(end?.x ?? 0) - x, (end?.y ?? 0) - 3 * origin.r]),
      resource,
    ].join();
  });
  return { land: land.sort(), ports: harbours.sort() };
}

test.each(MAPS.map(({ name }, map) => [name, map] as const))(
  'the %s map can be copied exactly as it was played',
  (_, map) => {
    for (let i = 0; i < 20; i++) {
      const played = setUp(map);
      const copy = copyOf(played, map);
      expect(copy.players).toEqual(MAPS[map]?.players);
      expect(CUSTOM_MAPS.problems(copy)).toEqual([]);
      // Nothing is left to shuffle, so every match on it is the same.
      const again = setUp(asCreation(copy));
      expect(describe(again)).toEqual(describe(played));
      // And so is a copy of the copy.
      expect(copyOf(again, asCreation(copy))).toEqual(copy);
      expect(mapFrom(optionsWith(asCreation(copy))).cardsPerResource).toBe(
        MAPS[map]?.cardsPerResource,
      );
    }
  },
);

test('a saved deck stays the same on any map', () => {
  const [regular, expanded] = [MAPS[0].deck, MAPS[1]?.deck ?? MAPS[0].deck];
  const choice: DeckChoice = { custom: true, on: ['spy'], counts: { roads: 3 } };
  const exact = exactDeck(choice, regular);
  expect(deckFrom(exact, regular)).toEqual(deckFrom(choice, regular));
  expect(deckFrom(exact, expanded)).toEqual(deckFrom(choice, regular));
  expect(deckFrom(choice, expanded)).not.toEqual(deckFrom(choice, regular));
});
