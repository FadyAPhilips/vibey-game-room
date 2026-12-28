import { createRandom, playMove, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import { moja, type State } from '../src/index.ts';
import { OPTIONS } from '../src/options.ts';
import { SPECIALS } from '../src/specials.ts';
import { card, counts, move, play, random, rules, table, waitingFor } from './table.ts';

const leave = (state: State, seat: number) => moja.leave?.(state, seat, random) as State;
const skip = card('yellow', 'skip');
const reverse = card('yellow', 'reverse');
const seven = card('yellow', '7');
const zero = card('yellow', '0');

test('someone who leaves puts their cards in the draw pile, and turns pass them by', () => {
  const start = table([[skip], [], [], []]);
  const state = leave(start, 1);
  expect(state).toMatchObject({ turn: 0, left: [1], news: [{ type: 'leave', seat: 1 }] });
  expect(counts(state)).toEqual([4, 0, 3, 3]);
  expect(state.drawPile).toHaveLength(start.drawPile.length + 3);
  expect(start.left).toEqual([]);
  expect(moja.winners(state)).toBeNull();
  expect(moja.active(state)).toEqual([0, 2, 3]);
  expect(() => move(state, 1, { type: 'draw' })).toThrow("It isn't your turn.");

  expect(moja.viewFor(state, 0).next).toBe(2);
  expect(play(state, 0, skip)).toMatchObject({ turn: 3, news: [{}, { missed: { seat: 2 } }] });
  expect(move({ ...state, turn: 3 }, 3, { type: 'draw' }).turn).toBe(0);
});

test('a turn passes on with what was waiting, but without a drawn card', () => {
  const waiting = { type: 'stack', count: 4, level: 2 } as const;
  const state = leave(table([[], [], []], { turn: 1, waiting, ...rules('stacking') }), 1);
  expect([state.turn, waitingFor(state)]).toEqual([2, 4]);
  expect(counts(move(state, 2, { type: 'draw' }))).toEqual([3, 0, 7]);

  const drawing = table([[], [], []], { direction: -1 });
  const drawn = drawing.hands[0]?.[0]?.id as number;
  expect(leave({ ...drawing, drawn }, 0)).toMatchObject({ turn: 2, drawn: null });
});

test('someone else can still be caught, but not whoever left', () => {
  const state = table([[], [], []], { turn: 1, uncalled: 0, called: [2] });
  expect(leave(state, 1)).toMatchObject({ uncalled: 0, called: [2] });
  expect(leave(state, 0).uncalled).toBeNull();
  expect(leave(state, 2).called).toEqual([]);
});

test('cards only affect those still playing', () => {
  const sevens = rules('sevensAndZeros');
  const start = table([[zero, seven, reverse], [card('green', '1')], [], []], sevens);
  const state = leave(start, 1);
  // Hands move from 0 to 2, from 2 to 3, and from 3 to 0.
  const passed = play(state, 0, zero);
  expect(passed.hands).toEqual([state.hands[3], [], expect.any(Array), state.hands[2]]);
  expect(passed.hands[2]).toHaveLength(5);
  expect(() => move(state, 0, { type: 'play', card: seven.id, target: 1 })).toThrow(
    'Choose another player.',
  );
  // With 2 players left, a reverse is a skip.
  expect(play(leave(state, 2), 0, reverse).turn).toBe(0);
});

test('the last one left wins', () => {
  const state = leave(leave(table([[], [], []]), 0), 2);
  expect(moja.winners(state)).toEqual([1]);
  expect(moja.active(state)).toEqual([]);
  expect(moja.viewFor(state, 1).allHands).toEqual([[], state.hands[1], []]);
});

const specials = Object.fromEntries(SPECIALS.map(({ id }) => [id, true]));
test.each([3, 6, 10])('games of %i finish while people leave', (players) => {
  let seed = players;
  const dice = createRandom((max) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  });
  for (let game = 0; game < 20; game++) {
    let state = moja.setup(players, dice, { ...readOptions(OPTIONS), ...specials });
    for (let moves = 1; !moja.winners(state); moves++) {
      expect(moves).toBeLessThan(5000);
      if (moves % 15 === 0) {
        const seats = moja.active(state);
        state = moja.leave?.(state, seats[dice.int(seats.length)] as number, dice) as State;
        continue;
      }
      const { turn } = state;
      const { playable, hasDrawn } = moja.viewFor(state, turn);
      const others = moja.active(state).filter((seat) => seat !== turn);
      const input = playable.length
        ? {
            type: 'play',
            card: playable[dice.int(playable.length)],
            color: 'green',
            target: others[dice.int(others.length)],
          }
        : { type: hasDrawn ? 'keep' : 'draw' };
      state = playMove(moja, state, turn, input, dice);
      for (const seat of state.left) expect(state.hands[seat]).toEqual([]);
      expect(state.left).not.toContain(state.turn);
    }
    expect(state.left).not.toContain(moja.winners(state)?.[0]);
  }
});
