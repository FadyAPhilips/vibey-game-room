import { IllegalMove, type Random } from '@vibey/engine';
import { exploredHexes } from './fog.ts';
import type { State } from './index.ts';
import { addToLog } from './log.ts';
import { createMap, layOut } from './map.ts';
import type { MapPlan } from './maps.ts';
import type { HouseRules } from './options.ts';

/** The seats in the order they play. It only differs from the seats after a vote for a new map. */
export const orderOf = ({ order, hands }: Pick<State, 'order' | 'hands'>): number[] =>
  order ?? [...hands.keys()];

export function seatAfter(state: State, seat: number) {
  const order = orderOf(state);
  return order[(order.indexOf(seat) + 1) % order.length] as number;
}

/** A shuffled map with nothing built on it yet. */
export function layTable(plan: MapPlan, rules: HouseRules, random: Random) {
  const { hexes, ports } = createMap(plan, random);
  const deserts = hexes.flatMap(({ terrain }, hex) => (terrain === 'desert' ? [hex] : []));
  const { corners, edges } = layOut(hexes);
  // In full fog, a piece standing there would give away where a desert is.
  const start = () =>
    deserts.length > 0 && rules.fog !== 'full'
      ? (deserts[random.int(deserts.length)] as number)
      : null;
  return {
    hexes,
    ports,
    robber: start(),
    merchant: rules.merchant ? start() : null,
    buildings: corners.map(() => null),
    roads: edges.map(() => null),
  };
}

export function startVoting(state: State, plan: MapPlan, round = 1) {
  state.plan = plan;
  state.phase = { name: 'voting', round, votes: state.hands.map(() => null) };
}

export function startPlacing(state: State) {
  delete state.plan;
  state.phase = { name: 'placing', round: 1, settlement: null };
}

/** More than half must want a new map. Then everyone votes again on that one. */
export function vote(state: State, seat: number, again: boolean, random: Random) {
  const { phase, plan, rules } = state;
  if (phase.name !== 'voting' || !plan || !rules) throw new IllegalMove("You can't vote now.");
  if (phase.votes[seat] !== null) throw new IllegalMove('You already voted.');
  phase.votes[seat] = again;
  const count = (choice: boolean) => phase.votes.filter((one) => one === choice).length;
  const half = phase.votes.length / 2;
  if (count(true) > half) {
    Object.assign(state, layTable(plan, rules, random));
    state.order = random.shuffle(orderOf(state));
    state.turn = state.order[0] as number;
    startVoting(state, plan, phase.round + 1);
    addToLog(state, { type: 'reshuffle', seat });
  } else if (count(false) >= half) startPlacing(state);
}

/** Everyone places once in order, then again in reverse. */
export function finishPlacing(state: State, round: 1 | 2) {
  const order = orderOf(state);
  const at = order.indexOf(state.turn);
  if (round === 2 && at === 0) {
    if (state.rules?.moveRoad) letMove(state, 0);
    else state.phase = { name: 'rolling' };
    return;
  }
  const isLast = round === 1 && at === order.length - 1;
  if (!isLast) state.turn = order[at + (round === 1 ? 1 : -1)] as number;
  state.phase = { name: 'placing', round: isLast ? 2 : round, settlement: null };
}

/** A road that can be moved, and where to. */
export interface RoadMove {
  from: number;
  to: number[];
}

/** Each starting road stays beside its settlement, so it can only go to another side of it. */
export function roadMovesFor(state: State): RoadMove[] {
  const { hexes, roads, buildings, turn, phase } = state;
  if (phase.name !== 'moving') return [];
  const { corners, edges } = layOut(hexes);
  return edges.flatMap(({ ends }, from) => {
    if (roads[from] !== turn) return [];
    const home = ends.find((end) => buildings[end]?.seat === turn);
    const to = corners[home ?? -1]?.edges.filter((edge) => roads[edge] === null) ?? [];
    return to.length > 0 ? [{ from, to }] : [];
  });
}

/** Lets this player in the order move a road, or the first one after them who can. */
function letMove(state: State, at: number) {
  const order = orderOf(state);
  state.phase = { name: 'moving' };
  for (const seat of order.slice(at)) {
    state.turn = seat;
    if (roadMovesFor(state).length > 0) return;
  }
  state.turn = order[0] as number;
  state.phase = { name: 'rolling' };
}

/** Moves one starting road, or none if the move is null. Then it is the next player's choice. */
export function moveRoad(state: State, move: { from: number; to: number } | null) {
  if (state.phase.name !== 'moving') throw new IllegalMove("You can't move a road now.");
  const { turn: seat } = state;
  if (move) {
    const option = roadMovesFor(state).find(({ from }) => from === move.from);
    if (!option?.to.includes(move.to)) {
      throw new IllegalMove('Move one of your roads to another side of its settlement.');
    }
    // What was discovered from there stays on the map.
    if (state.rules?.fog) state.explored = [...exploredHexes(state)];
    state.roads[move.from] = null;
    state.roads[move.to] = seat;
    addToLog(state, { type: 'moved', seat });
  }
  letMove(state, orderOf(state).indexOf(seat) + 1);
}
