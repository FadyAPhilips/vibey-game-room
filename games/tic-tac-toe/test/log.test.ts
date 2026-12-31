import { expect, test } from 'vitest';
import { ticTacToe, type View } from '../src/index.ts';
import { logLines } from '../src/log.ts';

test('the log lists who marked what, in order', () => {
  let state = ticTacToe.setup(2, { int: () => 0, shuffle: (items) => [...items] }, {});
  for (const [i, cell] of [4, 0, 8].entries()) {
    state = ticTacToe.applyMove(state, i % 2, { cell }, { int: () => 0, shuffle: (a) => [...a] });
  }
  const lines = logLines(ticTacToe.viewFor(state, 0) as View, (seat) => ['You', 'Ben'][seat] ?? '');
  expect(lines).toEqual([
    { id: 1, text: 'You marked the centre.' },
    { id: 2, text: 'Ben marked the top left.' },
    { id: 3, text: 'You marked the bottom right.' },
  ]);
});
