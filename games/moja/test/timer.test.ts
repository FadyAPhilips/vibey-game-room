import { expect, test } from 'vitest';
import { moja, type State } from '../src/index.ts';
import { card, counts, move, play, random, rules, table, waitingFor } from './table.ts';

const timed = { turnSeconds: 30 };
const timeUp = (state: State) => moja.timeUp?.(state, random) as State;
const countdown = (state: State) => moja.countdowns?.(state)[0];

test('there is a timer only when the host wants one', () => {
  expect(moja.countdowns?.(moja.setup(2, random, {}))).toEqual([]);
  const state = moja.setup(2, random, { turnSeconds: 15 });
  expect(moja.countdowns?.(state)).toEqual([{ id: 'turn-0', seconds: 15 }]);
});

test('every turn has its own countdown, which nothing else restarts', () => {
  const skip = card('yellow', 'skip');
  const match = card('yellow', '1');
  const start = table([[skip], []], { ...timed, drawPile: [match] });
  const drawn = move(start, 0, { type: 'draw' });
  expect(drawn.drawn).toBe(match.id);
  expect(countdown(drawn)).toEqual(countdown(start));
  const caught = move({ ...start, uncalled: 1 }, 0, { type: 'catch', seat: 1 });
  expect(countdown(caught)).toEqual(countdown(start));

  // A skip with 2 players gives the same player another full turn.
  const again = play(start, 0, skip);
  expect(again.turn).toBe(0);
  expect(countdown(again)?.id).not.toBe(countdown(start)?.id);
  const left = moja.leave?.(table([[], [], []], timed), 0, random) as State;
  expect(countdown(left)?.id).toBe('turn-1');
});

test('someone who runs out of time draws a card and keeps it', () => {
  const start = table([[], []], { ...timed, drawPile: [card('yellow', '1')] });
  const state = timeUp(start);
  expect([state.turn, state.drawn, counts(state)]).toEqual([1, null, [4, 3]]);
  expect(state.news.map(({ type }) => type)).toEqual(['timeout', 'draw']);
  expect(start.news).toEqual([]);

  // Someone who had already drawn doesn't draw again.
  const drawn = move(start, 0, { type: 'draw' });
  expect(timeUp(drawn)).toMatchObject({ turn: 1, drawn: null });
  expect(counts(timeUp(drawn))).toEqual([4, 3]);
});

test('running out of time takes what is waiting', () => {
  const waiting = { type: 'stack', count: 6, level: 4 } as const;
  const state = timeUp(table([[], []], { ...timed, waiting, ...rules('stacking') }));
  expect([state.turn, waitingFor(state), counts(state)]).toEqual([1, 0, [9, 3]]);
});

test('the timer stops at the end', () => {
  const won = table([[], []], { ...timed, hands: [[], [card('green', '1')]] });
  expect(moja.countdowns?.(won)).toEqual([]);
});

test('a match where nobody ever plays keeps going', () => {
  let state = moja.setup(3, random, { ...timed, drawUntil: true });
  for (let turn = 0; turn < 300; turn++) {
    expect(state.turn).toBe(turn % 3);
    state = timeUp(state);
  }
  expect(state.drawPile).toEqual([]);
});
