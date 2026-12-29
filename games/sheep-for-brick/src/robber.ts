import { IllegalMove, type Random } from '@vibey/engine';
import { shownPointsOf } from './awards.ts';
import type { Hand, State, Step } from './index.ts';
import { addToLog } from './log.ts';
import { layOut, RESOURCES, type Resource } from './map.ts';
import { merchantSpotsFor } from './merchant.ts';
import { rogueSpotsFor } from './rogue.ts';
import { addTokens, canPay } from './trade.ts';

/** Somewhere the robber can go, and the players who could be robbed there. */
export interface Target {
  hex: number;
  victims: number[];
}

/** The usual limit, also for matches from before it could be chosen. */
const DISCARD_LIMIT = 7;

export const countCards = (hand: Hand) => RESOURCES.reduce((sum, r) => sum + hand[r], 0);

/** Every card in a hand, one by one. */
export const cardsOf = (hand: Hand) => RESOURCES.flatMap((r) => Array<Resource>(hand[r]).fill(r));

/** The house rule that keeps the robber away until everyone has had two turns. */
export const isGentle = ({ rules, turnsTaken = 0, hands }: State) =>
  rules?.gentleStart === true && turnsTaken < 2 * hands.length;

/** Players showing this few points are safe when the trailing player is protected. */
const PROTECTED_POINTS = 2;
export const isProtected = (state: State, seat: number) =>
  state.rules?.protectTrailing === true && shownPointsOf(state, seat) <= PROTECTED_POINTS;

/** The players with a building beside a hex. */
export function ownersBeside({ hexes, buildings }: State, hex: number): number[] {
  const seats = layOut(hexes).corners.flatMap((corner, i) => {
    const owner = corner.hexes.includes(hex) ? buildings[i]?.seat : undefined;
    return owner === undefined ? [] : [owner];
  });
  return [...new Set(seats)].sort();
}

/** After a 7: first everyone with too many cards or tokens discards, then the robber moves. */
export function startRobbing(state: State) {
  if (isGentle(state)) {
    state.phase = { name: 'building' };
    addToLog(state, { type: 'gentle', seat: state.turn });
    return;
  }
  const limit = state.rules?.discardLimit ?? DISCARD_LIMIT;
  const lostOf = (count: number) => (count > limit ? Math.floor(count / 2) : 0);
  // Tokens are all the same, so there is nothing to choose.
  for (const [seat, tokens] of [...(state.tokens ?? [])].entries()) {
    const count = lostOf(tokens);
    if (count === 0) continue;
    addTokens(state, seat, -count);
    addToLog(state, { type: 'spoil', seat, count });
  }
  const owed = state.hands.map((hand) => lostOf(countCards(hand)));
  if (owed.some((count) => count > 0)) state.phase = { name: 'discarding', owed };
  else startMovingRobber(state);
}

/**
 * Lets the current player move the robber, unless there is nowhere it may go. After a knight, the
 * Merchant or the Rogue can be moved instead.
 */
export function startMovingRobber(state: State, next?: Step) {
  state.phase = { name: 'robbing', next };
  const spots = [targetsFor(state), merchantSpotsFor(state), rogueSpotsFor(state)];
  if (spots.every(({ length }) => length === 0)) {
    state.phase = { name: next ?? 'building' };
    addToLog(state, { type: 'stuck', seat: state.turn });
  }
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
  addToLog(state, { type: 'discard', seat, count: owed });
  if (phase.owed.every((count) => count === 0)) startMovingRobber(state);
}

/** Every hex the robber may move to, which is never the one it is on. Only players with cards can be robbed. */
export function targetsFor(state: State): Target[] {
  return state.hexes.flatMap((_, hex) => {
    if (hex === state.robber) return [];
    const seats = ownersBeside(state, hex);
    if (seats.some((seat) => isProtected(state, seat))) return [];
    const victims = seats.filter(
      (seat) => seat !== state.turn && countCards(state.hands[seat] as Hand) > 0,
    );
    return [{ hex, victims }];
  });
}

/** Moves the robber and steals a random card. The victim is null only if nobody can be robbed. */
export function moveRobber(state: State, hex: number, victim: number | null, random: Random) {
  if (state.phase.name !== 'robbing') throw new IllegalMove("You can't move the robber now.");
  const target = targetsFor(state).find((option) => option.hex === hex);
  if (!target) {
    throw new IllegalMove(
      state.hexes[hex] && hex !== state.robber
        ? `That hex is protected: a player there shows ${PROTECTED_POINTS} points or fewer.`
        : 'Move the robber to a different hex.',
    );
  }
  if (victim === null ? target.victims.length > 0 : !target.victims.includes(victim)) {
    throw new IllegalMove('Choose a player with cards beside that hex.');
  }
  state.robber = hex;
  state.phase = { name: state.phase.next ?? 'building' };
  if (victim === null) {
    addToLog(state, { type: 'robber', seat: state.turn, victim, resource: null });
    return;
  }

  const theirs = state.hands[victim] as Hand;
  const cards = cardsOf(theirs);
  const resource = cards[random.int(cards.length)] as Resource;
  theirs[resource]--;
  (state.hands[state.turn] as Hand)[resource]++;
  addToLog(state, { type: 'robber', seat: state.turn, victim, resource });
}
