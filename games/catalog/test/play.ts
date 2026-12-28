import { createRandom, type Game, playMove } from '@vibey/engine';

/** The same numbers every time. */
export function fixedRandom(seed: number) {
  let last = seed;
  return createRandom((max) => {
    last = (last * 48271) % 2147483647;
    return last % max;
  });
}

/** A move the rules allow, for games where letting the time run out isn't enough. */
function moveFor(game: Game, state: unknown): { seat: number; move: unknown } | undefined {
  const seat = (game.turn ?? game.active)(state)[0] as number;
  const view = game.viewFor(state, seat);
  if (game.id === 'tic-tac-toe') {
    return { seat, move: { cell: (view as { cells: unknown[] }).cells.indexOf(null) } };
  }
  if (game.id === 'moja') {
    const { playable, color, counts } = view as {
      playable: number[];
      color: string;
      counts: number[];
    };
    const target = (seat + 1) % counts.length;
    if (playable.length > 0) {
      return { seat, move: { type: 'play', card: playable[0], color, target } };
    }
  }
}

/** Plays a match on by itself, until it ends or this many things have happened. */
export function playOn(game: Game, start: unknown, steps: number, seed = 1) {
  const random = fixedRandom(seed);
  let state = start;
  for (let i = 0; i < steps && !game.winners(state); i++) {
    const next = moveFor(game, state);
    if (next) state = playMove(game, state, next.seat, next.move, random);
    else if (game.timeUp) state = game.timeUp(state, random);
    else throw new Error(`Add a way to play ${game.name} here.`);
  }
  return state;
}
