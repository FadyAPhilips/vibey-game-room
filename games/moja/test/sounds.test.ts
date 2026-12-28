import { expect, test } from 'vitest';
import type { News, State } from '../src/index.ts';
import { soundOf } from '../src/sounds.ts';
import { card, move, play, rules, table } from './table.ts';

const heardBy = (state: State, seat: number) => soundOf(state.news.at(-1) as News, seat);

test('nothing sounds different when someone forgets to call', () => {
  const start = table([[card('yellow', '1')], []]);
  const one = card('yellow', '1');
  // Down to one card, once with a call and once without.
  const hands = [[one, card('green', '4')], start.hands[1] ?? []];
  const forgot = play({ ...start, hands }, 0, one);
  const called = play(move({ ...start, hands }, 0, { type: 'call' }), 0, one);
  expect([forgot.uncalled, called.uncalled]).toEqual([0, null]);
  for (const seat of [0, 1]) expect(heardBy(forgot, seat)).toEqual(heardBy(called, seat));
});

test('whoever is hit hears it, and others only hear the cards', () => {
  const four = card(null, 'wild draw four');
  const hit = play(table([[four], [], []]), 0, four, 'green');
  expect(heardBy(hit, 1).length).toBeGreaterThan(heardBy(hit, 2).length);
  expect(heardBy(hit, 0)).toEqual(heardBy(hit, 2));
});

test('the warning rises as a stack grows', () => {
  const [two, four] = [card('yellow', 'draw two'), card(null, 'wild draw four')];
  const pitch = (state: State) => heardBy(state, 2).find(({ wave }) => wave === 'square')?.from;
  const first = play(table([[two], [four], []], rules('stacking')), 0, two);
  const second = play(first, 1, four, 'green');
  expect(pitch(second)).toBeGreaterThan(pitch(first) as number);
});

test('taking many cards does not go on and on', () => {
  const end = Math.max(
    ...soundOf({ id: 1, seat: 0, type: 'take', count: 40 }, 0).map(
      ({ at = 0, length }) => at + length,
    ),
  );
  expect(end).toBeLessThan(1);
});
