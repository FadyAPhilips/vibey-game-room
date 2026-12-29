import type { State } from './index.ts';
import { type Hex, layOut } from './map.ts';

/** A hex as players may see it. */
export interface SeenHex extends Omit<Hex, 'terrain'> {
  terrain: Hex['terrain'] | 'unknown';
  /** Whether fog hides its number, and with full fog its terrain too. */
  isHidden?: boolean;
}

/**
 * The hexes with a road or building at one of their corners, or that had one. These are clear for
 * everyone.
 */
export function exploredHexes({ hexes, buildings, roads, explored = [] }: State): Set<number> {
  const { corners, edges } = layOut(hexes);
  const reached = [
    ...buildings.flatMap((building, corner) => (building ? [corner] : [])),
    ...edges.flatMap(({ ends }, edge) => (roads[edge] === null ? [] : ends)),
  ];
  return new Set([...explored, ...reached.flatMap((corner) => corners[corner]?.hexes ?? [])]);
}

/** The map without what is still hidden. Everything is shown once the game is over. */
export function seenHexes(state: State, isOver: boolean): SeenHex[] {
  const fog = state.rules?.fog;
  if (!fog || isOver) return state.hexes;
  const explored = exploredHexes(state);
  return state.hexes.map((hex, i) => {
    if (explored.has(i)) return hex;
    if (fog === 'full')
      return { q: hex.q, r: hex.r, terrain: 'unknown', token: null, isHidden: true };
    // Everyone can see that a desert has no number.
    return hex.terrain === 'desert' ? hex : { ...hex, token: null, isHidden: true };
  });
}
