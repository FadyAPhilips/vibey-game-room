import { games } from '@vibey/catalog';
import type { GameInfo } from '@vibey/engine';

export const findGame = (id?: string) => games.find((game) => game.id === id);

export function playerCount({ minPlayers, maxPlayers }: GameInfo) {
  return minPlayers === maxPlayers
    ? `${minPlayers} players`
    : `${minPlayers}–${maxPlayers} players`;
}
