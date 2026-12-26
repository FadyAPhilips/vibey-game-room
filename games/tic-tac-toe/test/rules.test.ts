import { createRandom, playMove } from '@vibey/engine';
import { expect, test } from 'vitest';
import { ticTacToe } from '../src/index.ts';

const random = createRandom(() => 0);
const move = (state: ReturnType<typeof ticTacToe.setup>, seat: number, input: unknown) =>
  playMove(ticTacToe, state, seat, input, random);

/** Plays cells in order, with the two seats taking turns. */
const after = (...cells: number[]) =>
  cells.reduce(
    (state, cell, turn) => move(state, turn % 2, { cell }),
    ticTacToe.setup(2, random, {}),
  );

test('players take turns, starting with seat 0', () => {
  expect(ticTacToe.active(after())).toEqual([0]);
  expect(ticTacToe.active(after(4))).toEqual([1]);
  expect(() => move(after(4), 0, { cell: 0 })).toThrow("It isn't your turn.");
});

test('a taken square and nonsense moves are refused', () => {
  expect(() => move(after(4), 1, { cell: 4 })).toThrow('That square is taken.');
  for (const input of [
    null,
    undefined,
    4,
    {},
    { cell: 9 },
    { cell: -1 },
    { cell: 1.5 },
    { cell: '1' },
  ]) {
    expect(() => move(after(), 0, input)).toThrow("That isn't a valid move.");
  }
});

test('three in a row wins and ends the game', () => {
  const rows = after(0, 3, 1, 4, 2);
  expect(ticTacToe.winners(rows)).toEqual([0]);
  expect(ticTacToe.viewFor(rows, 1).line).toEqual([0, 1, 2]);
  expect(ticTacToe.active(rows)).toEqual([]);
  expect(() => move(rows, 1, { cell: 5 })).toThrow('This match is over.');
  expect(ticTacToe.winners(after(0, 2, 1, 4, 8, 6))).toEqual([1]);
});

test('a full board without a line is a draw, but a win on the last square counts', () => {
  expect(ticTacToe.winners(after(0, 1, 2, 4, 3, 5, 7, 6))).toBeNull();
  expect(ticTacToe.winners(after(0, 1, 2, 4, 3, 5, 7, 6, 8))).toEqual([]);
  expect(ticTacToe.winners(after(0, 1, 2, 3, 4, 5, 7, 6, 8))).toEqual([0]);
});
