import { createRandom, type Options, playMove, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import { pointsFor } from '../src/cards.ts';
import { type Card, moja, type State } from '../src/index.ts';
import { latestOf } from '../src/log.ts';
import { OPTIONS } from '../src/options.ts';
import { SPECIALS } from '../src/specials.ts';
import { card, move, play, random, table } from './table.ts';

const to100 = { pointLimit: 100 };
const last = card('yellow', '1');
/** Seat 0 is about to go out. The others hold these. */
const nearEnd = (others: Card[][], changes: Partial<State> = {}) =>
  table([[], ...others], { ...to100, hands: [[last], ...others], ...changes });
const finish = (state: State) => play(state, 0, last);
const ready = (state: State, seat: number) => move(state, seat, { type: 'ready' });
const leave = (state: State, seat: number) => moja.leave?.(state, seat, random) as State;

test('every kind of card has its points', () => {
  expect([card('red', '0'), card('red', '7'), card('red', '9')].map(pointsFor)).toEqual([0, 7, 9]);
  for (const face of ['skip', 'reverse', 'draw two'] as const) {
    expect(pointsFor(card('blue', face))).toBe(20);
  }
  for (const face of ['wild', 'wild draw four'] as const)
    expect(pointsFor(card(null, face))).toBe(50);
  for (const { face } of SPECIALS) expect(pointsFor(card(null, face))).toBe(75);
});

test('cards left in a hand are added to its own total, and another round follows', () => {
  const start = nearEnd([[card('red', '8'), card(null, 'wild')], [card('red', 'skip')]], {
    totals: [30, 10, 0],
  });
  const over = finish(start);
  expect(over).toMatchObject({
    totals: [30, 68, 20],
    roundOver: { winner: 0, points: [0, 58, 20], ready: [] },
  });
  expect([moja.winners(over), moja.scores?.(over)]).toEqual([null, null]);
  expect(moja.viewFor(over, 1)).toMatchObject({ allHands: over.hands, playable: [] });
  expect(() => move(over, 1, { type: 'draw' })).toThrow('This round is over.');

  let state = ready(ready(over, 0), 2);
  expect(moja.active(state)).toEqual([1]);
  expect(() => ready(state, 2)).toThrow();
  state = ready(state, 1);
  // The winner starts the next round.
  expect(state).toMatchObject({ round: 2, turn: 0, roundOver: null, totals: [30, 68, 20] });
  expect(state.hands.map((hand) => hand.length)).toEqual([7, 7, 7]);
  // The log goes on, but the table only shows this round.
  expect(state.news.length).toBeGreaterThan(over.news.length);
  expect(latestOf(state.news)).toMatchObject([{ type: 'deal', seat: 0, round: 2 }]);
  expect(state.news.at(-1)?.id).toBeGreaterThan(over.news.at(-1)?.id as number);
  expect(moja.viewFor(state, 1).allHands).toBeNull();
  expect(() => ready(state, 1)).toThrow('The next round has already started.');
});

test('whoever reaches the limit loses, and the fewest points win', () => {
  const others = [[card(null, 'wild')], [card('red', '5')]];
  const totals = [40, 50, 20];
  const over = finish(nearEnd(others, { totals }));
  expect(over.totals).toEqual([40, 100, 25]);
  expect(moja.winners(over)).toEqual([2]);
  expect(moja.scores?.(over)).toEqual([40, 100, 25]);
  expect([moja.active(over), moja.countdowns?.(over)]).toEqual([[], []]);
  expect(moja.viewFor(over, 0).isMatchOver).toBe(true);

  expect(moja.winners(finish(nearEnd(others, { totals: [25, 50, 20] })))).toEqual([0, 2]);
  expect(moja.winners(finish(nearEnd(others, { totals: [25, 49, 20] })))).toBeNull();
});

test('a draw card played last counts for whoever has to take the cards', () => {
  const two = card('yellow', 'draw two');
  const drawPile = [card('red', '4'), card('red', '3')];
  const start = nearEnd([[card('red', '1')], [card('red', '2')]], { drawPile });
  const over = play({ ...start, hands: [[two], ...start.hands.slice(1)] }, 0, two);
  expect(over.totals).toEqual([0, 8, 2]);
});

test('the next round starts by itself, with a timer of its own', () => {
  const over = finish(nearEnd([[card('red', '1')]], { turnSeconds: 15 }));
  expect(moja.countdowns?.(over)).toEqual([{ id: 'break-1', seconds: 30 }]);
  const next = moja.timeUp?.(over, random) as State;
  expect(next).toMatchObject({ round: 2, roundOver: null });
  expect(moja.countdowns?.(next)?.[0]?.id).not.toBe(moja.countdowns?.(nearEnd([[last]]))?.[0]?.id);
});

test('leaving between rounds holds nobody up', () => {
  const over = finish(nearEnd([[card('red', '1')], [card('red', '2')], [card('red', '3')]]));
  // The winner left, so the player after them starts.
  const state = ready(ready(ready(leave(over, 0), 1), 2), 3);
  expect(state).toMatchObject({ round: 2, turn: 1, left: [0] });
  expect(state.hands.map((hand) => hand.length)).toEqual([0, 7, 7, 7]);
  expect(leave(ready(ready(ready(over, 0), 1), 2), 3)).toMatchObject({ round: 2, roundOver: null });

  const alone = leave(leave(leave(over, 0), 1), 2);
  expect([moja.winners(alone), moja.scores?.(alone)]).toEqual([[3], null]);
});

test('a match of one round has no points', () => {
  const over = finish(nearEnd([[card(null, 'mirror')]], { pointLimit: 0 }));
  expect([moja.winners(over), moja.scores?.(over), over.roundOver]).toEqual([[0], null, null]);
});

const specials = Object.fromEntries(SPECIALS.map(({ id }) => [id, true]));
test.each<[number, Options]>([
  [2, {}],
  [4, specials],
  [10, {}],
])('matches to points with %i players finish', (players, extra) => {
  let seed = players;
  const dice = createRandom((max) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  });
  for (let match = 0; match < 5; match++) {
    let state = moja.setup(players, dice, { ...readOptions(OPTIONS), ...extra, pointLimit: 300 });
    for (let moves = 0; !moja.winners(state); moves++) {
      expect(moves).toBeLessThan(20000);
      const [seat] = (moja.turn?.(state) ?? []) as [number];
      const { playable, hasDrawn, roundOver } = moja.viewFor(state, seat);
      const choice = playable[dice.int(playable.length || 1)];
      const target = (seat + 1) % players;
      const other = roundOver ? 'ready' : hasDrawn ? 'keep' : 'draw';
      const input =
        choice === undefined
          ? { type: other }
          : { type: 'play', card: choice, color: 'red', target };
      state = playMove(moja, state, seat, input, dice);
    }
    const scores = moja.scores?.(state) as number[];
    expect(Math.max(...scores)).toBeGreaterThanOrEqual(300);
    for (const seat of moja.winners(state) ?? []) expect(scores[seat]).toBe(Math.min(...scores));
  }
});
