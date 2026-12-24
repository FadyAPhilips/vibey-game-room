import type { GameInfo } from '@vibey/engine';
import { ticTacToe } from '@vibey/tic-tac-toe';

/** Every game shown in the launcher. Add new games here. */
export const games: GameInfo[] = [ticTacToe];

export function playerCount({ minPlayers, maxPlayers }: GameInfo) {
  return minPlayers === maxPlayers
    ? `${minPlayers} players`
    : `${minPlayers}–${maxPlayers} players`;
}
