import type { State } from './index.ts';
import { addToLog } from './log.ts';
import { layOut } from './map.ts';

const MIN_ROAD = 5;
const MIN_ARMY = 3;

/**
 * The most connected roads a player has in one line, without using any road twice. An opponent's
 * building ends the line.
 */
export function roadLengthOf(state: Pick<State, 'hexes' | 'roads' | 'buildings'>, seat: number) {
  const { corners, edges } = layOut(state.hexes);
  const used = new Set<number>();
  const longestFrom = (corner: number): number => {
    const building = state.buildings[corner];
    if (used.size > 0 && building && building.seat !== seat) return 0;
    let best = 0;
    for (const edge of corners[corner]?.edges ?? []) {
      if (state.roads[edge] !== seat || used.has(edge)) continue;
      used.add(edge);
      const next = edges[edge]?.ends.find((end) => end !== corner) as number;
      best = Math.max(best, 1 + longestFrom(next));
      used.delete(edge);
    }
    return best;
  };
  return Math.max(...corners.map((_, corner) => longestFrom(corner)));
}

/** The holder keeps it on a tie. If they lose it and several others tie, nobody has it. */
export function updateLongestRoad(state: State) {
  const lengths = state.hands.map((_, seat) => roadLengthOf(state, seat));
  const longest = Math.max(MIN_ROAD, ...lengths);
  const leaders = lengths.flatMap((length, seat) => (length === longest ? [seat] : []));
  const holder = state.longestRoad ?? null;
  if (holder !== null && leaders.includes(holder)) return;
  const next = leaders.length === 1 ? (leaders[0] as number) : null;
  state.longestRoad = next;
  if (next !== null) addToLog(state, { type: 'award', seat: next, award: 'road', from: holder });
  else if (holder !== null) addToLog(state, { type: 'lost', seat: holder });
}

/** Called after this player's army grew. */
export function updateLargestArmy(state: State, seat: number) {
  const armyOf = (player: number) => state.knights?.[player] ?? 0;
  const holder = state.largestArmy ?? null;
  const toBeat = holder === null ? MIN_ARMY - 1 : armyOf(holder);
  if (seat === holder || armyOf(seat) <= toBeat) return;
  state.largestArmy = seat;
  addToLog(state, { type: 'award', seat, award: 'army', from: holder });
}

/** Everything this player has, including their secret victory point cards. */
export function pointsOf(state: State, seat: number) {
  return shownPointsOf(state, seat) + secretPointsOf(state, seat).length;
}

/** The victory point cards that only this player knows about. */
const secretPointsOf = ({ cards }: State, seat: number) =>
  cards?.held[seat]?.filter(({ card, isShown }) => card === 'point' && !isShown) ?? [];

/** Shows them to everyone from now on. Returns how many there were. */
export function revealPoints(state: State, seat: number) {
  const secret = secretPointsOf(state, seat);
  for (const held of secret) held.isShown = true;
  return secret.length;
}

/** The points everyone can see. */
export function shownPointsOf(
  {
    buildings,
    longestRoad,
    largestArmy,
    cards,
  }: Pick<State, 'buildings' | 'longestRoad' | 'largestArmy' | 'cards'>,
  seat: number,
) {
  const shown = cards?.held[seat]?.filter(({ isShown }) => isShown).length ?? 0;
  return buildings.reduce(
    (sum, building) => (building?.seat === seat ? sum + (building.isCity ? 2 : 1) : sum),
    shown + (longestRoad === seat ? 2 : 0) + (largestArmy === seat ? 2 : 0),
  );
}
