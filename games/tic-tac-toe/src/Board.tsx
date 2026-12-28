import type { BoardProps } from '@vibey/engine';
import './board.css';
import type { Move, View } from './index.ts';

const MARKS = ['X', 'O'];

export function Board({ view, seat, players, status, canAct, play }: BoardProps<View, Move>) {
  return (
    <div className="ttt">
      <h2 role="status">{status}</h2>
      <p>
        {MARKS[seat]
          ? `You are ${MARKS[seat]}.`
          : players.map((name, player) => `${name} is ${MARKS[player]}.`).join(' ')}
      </p>
      <div className="ttt-board">
        {view.cells.map((owner, cell) => {
          const mark = owner === null ? undefined : MARKS[owner];
          const place = `Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}`;
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell's position is its identity
              key={cell}
              type="button"
              className={view.line?.includes(cell) ? 'ttt-win' : undefined}
              aria-label={`${place}: ${mark ?? 'empty'}`}
              disabled={!canAct || mark !== undefined}
              onClick={() => play({ cell })}
            >
              {mark && (
                <svg viewBox="0 0 10 10" aria-hidden="true">
                  {mark === 'X' ? <path d="M2 2 8 8M8 2 2 8" /> : <circle cx="5" cy="5" r="3.2" />}
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
