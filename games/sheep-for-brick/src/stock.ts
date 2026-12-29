import type { Building, Hand, Piece, State } from './index.ts';
import type { Resource } from './map.ts';

export const PIECES: Record<Piece, number> = { road: 15, settlement: 5, city: 4 };

export const handOf = (count: number): Hand => ({
  wood: count,
  brick: count,
  sheep: count,
  wheat: count,
  ore: count,
});

/** Moves cards from the bank to a player, or back again if the count is negative. */
export function take(state: State, seat: number, resource: Resource, count: number) {
  state.bank[resource] -= count;
  (state.hands[seat] as Hand)[resource] += count;
}

/** What this player can still build. */
export function piecesLeft(
  { buildings, roads }: { buildings: (Building | null)[]; roads: (number | null)[] },
  seat: number,
): Record<Piece, number> {
  const mine = buildings.filter((building) => building?.seat === seat);
  const cities = mine.filter((building) => building?.isCity).length;
  return {
    road: PIECES.road - roads.filter((owner) => owner === seat).length,
    settlement: PIECES.settlement - (mine.length - cities),
    city: PIECES.city - cities,
  };
}
