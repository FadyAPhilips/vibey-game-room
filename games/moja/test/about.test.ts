import { expect, test } from 'vitest';
import { aboutCard, isMagic } from '../src/about.ts';
import { COLORS } from '../src/cards.ts';
import { type Card, moja, type State } from '../src/index.ts';
import { SPECIALS } from '../src/specials.ts';
import { card, play, rules, table } from './table.ts';

const about = (card: Card, state: State) => aboutCard(card, moja.viewFor(state, 0));

test('sevens and zeros are only explained while they do something', () => {
  const [off, on] = [table([[], []]), table([[], []], rules('sevensAndZeros'))];
  for (const face of ['7', '0'] as const) {
    expect(about(card('red', face), off)).toBeUndefined();
    expect(about(card('red', face), on)).toContain('hand');
    expect([isMagic(card('red', face), off), isMagic(card('red', face), on)]).toEqual([
      false,
      true,
    ]);
  }
  expect(about(card('red', '5'), on)).toBeUndefined();
});

test('every other card with an effect is explained', () => {
  const state = table([[], [], []]);
  const faces = ['skip', 'reverse', 'draw two', 'wild', 'wild draw four'] as const;
  for (const face of [...faces, ...SPECIALS.map(({ face }) => face)]) {
    expect(about(card(null, face), state), face).toBeTruthy();
  }
  expect(about(card(null, 'mirror'), state)).toBe('A copy of yellow 5.');
});

test('the explanation follows the rules of the match', () => {
  const two = card('red', 'draw two');
  expect(about(two, table([[], []]))).not.toContain('answer');
  expect(about(two, table([[], []], rules('stacking')))).toContain('answer');
  const reverse = card('red', 'reverse');
  expect(about(reverse, table([[], []]))).toContain('misses their turn');
  expect(about(reverse, table([[], [], []]))).toContain('other way');
});

test('a match saved by the first version still loads and plays', () => {
  const [seven, two] = [card('green', '7'), card('yellow', 'draw two')];
  const now = play(table([[two, seven], [seven], []], rules('stacking')), 0, two);
  const OLD = { yellow: 'orange', red: 'pink', green: 'teal', blue: 'purple' };
  const old = JSON.parse(
    COLORS.reduce(
      (json, color) => json.replaceAll(`"${color}"`, `"${OLD[color]}"`),
      JSON.stringify(now),
    ),
  );
  for (const key of ['pointLimit', 'round', 'totals', 'roundOver']) delete old[key];
  expect(old.color).toBe('orange');
  expect(moja.upgrade?.(old, 1)).toEqual(now);
});
