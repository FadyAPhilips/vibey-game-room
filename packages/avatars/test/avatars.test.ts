import { expect, test } from 'vitest';
import { ANIMALS, addressOf, photoOf, pictureOf } from '../src/index.ts';

test('a chosen picture is used, and anything else gives a lasting default', () => {
  expect(pictureOf({ id: 'a', image: 'owl' })).toBe('owl');
  const usual = pictureOf({ id: 'a', image: null });
  expect(ANIMALS).toContain(usual);
  expect(pictureOf({ id: 'a', image: 'https://example.com/photo.png' })).toBe(usual);
});

test('players without a picture get different animals', () => {
  const defaults = Array.from({ length: 200 }, (_, i) => pictureOf({ id: `player-${i}` }));
  expect(new Set(defaults).size).toBe(ANIMALS.length);
});

test('an uploaded photo can only come from this site', () => {
  const photo = photoOf('abc-123');
  expect(pictureOf({ id: 'a', image: photo })).toBe(photo);
  expect(addressOf(photo)).toBe('/api/players/photos/abc-123');
  for (const image of ['photo:', 'photo:../../logout', 'photo://example.com', 'photo:a\nb']) {
    expect(ANIMALS).toContain(pictureOf({ id: 'a', image }));
  }
});
