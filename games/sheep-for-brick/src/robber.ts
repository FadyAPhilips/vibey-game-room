import { IllegalMove, type Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { layOut, RESOURCES, type Resource } from './map.ts';
import { canPay } from './trade.ts';

export interface Robbery {
  thief: number;
  victim: number;
  /** Known only to the two of them. Null for everyone else. */
  resource: Resource | null;
}

/** Somewhere the robber can go, and the players who could be robbed there. */
export interface Target {
  hex: number;
  victims: number[];
}

/** Holding more cards than this when a 7 is rolled means discarding half. */
const SAFE_CARDS = 7;

export const countCards = (hand: Hand) => RESOURCES.reduce((sum, r) => sum + hand[r], 0);

/** After a 7: first everyone with too many cards discards, then the robber moves. */
export function startRobbing(state: State) {
  const owed = state.hands.map((hand) => {
    const count = countCards(hand);
    return count > SAFE_CARDS ? Math.floor(count / 2) : 0;
  });
  state.phase = owed.some((count) => count > 0)
    ? { name: 'discarding', owed }
    : { name: 'robbing' };
}

export function discard(state: State, seat: number, cards: Hand) {
  const { phase } = state;
  const owed = phase.name === 'discarding' ? (phase.owed[seat] ?? 0) : 0;
  if (phase.name !== 'discarding' || owed === 0) {
    throw new IllegalMove("You don't need to discard.");
  }
  if (countCards(cards) !== owed) throw new IllegalMove(`You need to discard ${owed} cards.`);
  const hand = state.hands[seat] as Hand;
  if (!canPay(hand, cards)) throw new IllegalMove("You don't have those cards.");
  for (const resource of RESOURCES) {
    hand[resource] -= cards[resource];
    state.bank[resource] += cards[resource];
  }
  phase.owed[seat] = 0;
  if (phase.owed.every((count) => count === 0)) state.phase = { name: 'robbing' };
}

/** Every hex but the one the robber is on. Only players with cards can be robbed. */
export function targetsFor(state: State): Target[] {
  const { corners } = layOut(state.hexes);
  return state.hexes.flatMap((_, hex) => {
    if (hex === state.robber) return [];
    const seats = corners.flatMap((corner, i) => {
      const owner = corner.hexes.includes(hex) ? state.buildings[i]?.seat : undefined;
      return owner === undefined ? [] : [owner];
    });
    const victims = [...new Set(seats)].filter(
      (seat) => seat !== state.turn && countCards(state.hands[seat] as Hand) > 0,
    );
    return [{ hex, victims: victims.sort() }];
  });
}

/** Moves the robber and steals a random card. The victim is null only if nobody can be robbed. */
export function moveRobber(state: State, hex: number, victim: number | null, random: Random) {
  if (state.phase.name !== 'robbing') throw new IllegalMove("You can't move the robber now.");
  const target = targetsFor(state).find((option) => option.hex === hex);
  if (!target) throw new IllegalMove('Move the robber to a different hex.');
  if (victim === null ? target.victims.length > 0 : !target.victims.includes(victim)) {
    throw new IllegalMove('Choose a player with cards beside that hex.');
  }
  state.robber = hex;
  state.phase = { name: state.phase.next ?? 'building' };
  state.robbery = null;
  if (victim === null) return;

  const theirs = state.hands[victim] as Hand;
  const cards = RESOURCES.flatMap((r) => Array<Resource>(theirs[r]).fill(r));
  const resource = cards[random.int(cards.length)] as Resource;
  theirs[resource]--;
  (state.hands[state.turn] as Hand)[resource]++;
  state.robbery = { thief: state.turn, victim, resource };
}

export function robberyFor({ robbery }: State, seat: number): Robbery | null {
  if (!robbery) return null;
  const knows = seat === robbery.thief || seat === robbery.victim;
  return knows ? robbery : { ...robbery, resource: null };
}
