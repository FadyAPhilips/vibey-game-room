import { type Game, IllegalMove } from '@vibey/engine';

/** Nine cells, left to right and top to bottom. Each holds the seat that marked it. */
export interface State {
  cells: (number | null)[];
  /** The cells in the order they were marked. */
  marked: number[];
}

export interface Move {
  cell: number;
}

export interface View extends State {
  /** The three winning cells, once there are any. */
  line: number[] | null;
}

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function winningLine({ cells }: State) {
  const isWon = ([a, b, c]: number[]) =>
    cells[a as number] !== null &&
    cells[a as number] === cells[b as number] &&
    cells[a as number] === cells[c as number];
  return LINES.find(isWon) ?? null;
}

function winners(state: State) {
  const line = winningLine(state);
  if (line) return [state.cells[line[0] as number] as number];
  return state.cells.includes(null) ? null : [];
}

export const ticTacToe: Game<State, Move, View> = {
  id: 'tic-tac-toe',
  name: 'Tic-tac-toe',
  description: 'Three in a row. Our test game for online play.',
  minPlayers: 2,
  maxPlayers: 2,
  spectators: true,
  version: 2,
  // Version 1 didn't keep the order, so its log starts empty.
  upgrade: (old) => ({ ...(old as State), marked: [] }),
  setup: () => ({ cells: Array(9).fill(null), marked: [] }),
  active: (state) =>
    winners(state) ? [] : [state.cells.filter((cell) => cell !== null).length % 2],
  parseMove(input) {
    const cell = (input as Partial<Move> | null)?.cell;
    if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell > 8) return;
    return { cell };
  },
  applyMove(state, seat, { cell }) {
    if (state.cells[cell] !== null) throw new IllegalMove('That square is taken.');
    return { cells: state.cells.with(cell, seat), marked: [...state.marked, cell] };
  },
  viewFor: (state) => ({ ...state, line: winningLine(state) }),
  winners,
};
