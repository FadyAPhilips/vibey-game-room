import { expect, test } from 'vitest';
import { ANIMALS, animalOf } from '../src/index.ts';

test('a chosen picture is used, and anything else gives a lasting default', () => {
  expect(animalOf({ id: 'a', image: 'owl' })).toBe('owl');
  const usual = animalOf({ id: 'a', image: null });
  expect(ANIMALS).toContain(usual);
  expect(animalOf({ id: 'a', image: 'https://example.com/photo.png' })).toBe(usual);
});

test('players without a picture get different animals', () => {
  const defaults = Array.from({ length: 200 }, (_, i) => animalOf({ id: `player-${i}` }));
  expect(new Set(defaults).size).toBe(ANIMALS.length);
});
