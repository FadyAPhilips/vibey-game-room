import { IllegalMove, type Random } from '@vibey/engine';
import { updateLargestArmy } from './awards.ts';
import { type Card, deckSize } from './deck.ts';
import type { Hand, State, Step } from './index.ts';
import { addToLog } from './log.ts';
import { RESOURCES, type Resource } from './map.ts';
import { MAPS } from './maps.ts';
import { playCustomCard, takeAsSpy } from './plays.ts';
import { countCards, isGentle, startMovingRobber } from './robber.ts';
import { handOf } from './stock.ts';
import { canPay, parseHand } from './trade.ts';

export type { Card } from './deck.ts';

const REGULAR_DECK = MAPS[0].deck;
export const DECK_SIZE = deckSize(REGULAR_DECK);
export const CARD_COST: Hand = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };

export interface HeldCard {
  card: Card;
  /** Bought or taken this turn, so it can't be played yet. */
  isNew: boolean;
  /** For a victory point that everyone has seen. It stays that way. */
  isShown?: boolean;
}

/** Secret: nobody sees the deck, and players only see their own cards. */
export interface Cards {
  deck: Card[];
  /** By seat. */
  held: HeldCard[][];
}

/** A card with everything its player chose for it. */
export type CardPlay =
  | { type: 'play'; card: 'knight' | 'roads' | 'personal' | 'tax' | 'fleet' }
  | { type: 'play'; card: 'plenty'; take: Hand }
  | { type: 'play'; card: 'monopoly'; resource: Resource }
  | { type: 'play'; card: 'thief' | 'spy' | 'masquerade'; victim: number }
  | { type: 'play'; card: 'demolish'; piece: 'road' | 'city'; place: number }
  | { type: 'play'; card: 'loaded'; total: number }
  | { type: 'play'; card: 'festival'; hex: number }
  | { type: 'play'; card: 'surveyor'; hexes: [number, number] };

export type CardMove =
  | { type: 'buy' }
  | CardPlay
  /** Cancels the card someone just played. */
  | { type: 'deny' }
  /** Lets it happen, without waiting for the time to run out. */
  | { type: 'allow' }
  /** What a spy takes. */
  | { type: 'take'; resource: Resource };

export function parseCardMove(input: unknown): CardMove | undefined {
  const { type, card, ...rest } = (input ?? {}) as Record<string, unknown>;
  const resource = RESOURCES.find((option) => option === rest.resource);
  if (type === 'buy' || type === 'deny' || type === 'allow') return { type };
  if (type === 'take') return resource && { type, resource };
  if (type !== 'play') return;
  const { take, victim, piece, place, total, hex, hexes } = rest;
  switch (card) {
    case 'knight':
    case 'roads':
    case 'personal':
    case 'tax':
    case 'fleet':
      return { type, card };
    case 'monopoly':
      return resource && { type, card, resource };
    case 'plenty': {
      const taken = parseHand(take);
      return taken && { type, card, take: taken };
    }
    case 'thief':
    case 'spy':
    case 'masquerade':
      return typeof victim === 'number' ? { type, card, victim } : undefined;
    case 'demolish':
      if ((piece !== 'road' && piece !== 'city') || typeof place !== 'number') return;
      return { type, card, piece, place };
    case 'loaded':
      return typeof total === 'number' ? { type, card, total } : undefined;
    case 'festival':
      return typeof hex === 'number' ? { type, card, hex } : undefined;
    case 'surveyor': {
      if (!Array.isArray(hexes) || hexes.length !== 2) return;
      const [first, second] = hexes;
      if (typeof first !== 'number' || typeof second !== 'number') return;
      return { type, card, hexes: [first, second] };
    }
  }
}

/** Matches saved by version 2 or earlier have no cards until this first gives them some. */
export function cardsIn(
  state: State,
  random: Random,
  counts: Partial<Record<Card, number>> = REGULAR_DECK,
): Cards {
  state.cards ??= {
    deck: random.shuffle(
      (Object.keys(counts) as Card[]).flatMap((card) => Array<Card>(counts[card] ?? 0).fill(card)),
    ),
    held: state.hands.map(() => []),
  };
  return state.cards;
}

export const canBuyCard = (state: State, seat: number) =>
  state.phase.name === 'building' &&
  state.turn === seat &&
  (state.cards?.deck.length ?? DECK_SIZE) > 0 &&
  canPay(state.hands[seat], CARD_COST);

/** Whether the rules allow a development card now. It must also be one from an earlier turn. */
export const canPlayCard = (
  { phase, turn, played }: Pick<State, 'phase' | 'turn' | 'played'>,
  seat: number,
) => turn === seat && !played && (phase.name === 'rolling' || phase.name === 'building');

/** How many resources year of plenty gives: fewer than 2 only if the bank has run out. */
export const plentyFrom = (bank: Hand) => Math.min(2, countCards(bank));

/** What the card does. It has left the player's hand, and `next` is the phase to go back to. */
function carryOut(state: State, move: CardPlay, next: Step, random: Random) {
  const { turn: seat } = state;
  const hand = state.hands[seat] as Hand;
  let gained: Hand | null = null;
  switch (move.card) {
    case 'knight':
      if (isGentle(state)) {
        throw new IllegalMove("Knights can't be played until everyone has had two turns.");
      }
      state.knights ??= state.hands.map(() => 0);
      state.knights[seat] = (state.knights[seat] ?? 0) + 1;
      break;
    case 'roads':
      state.phase = { name: 'roads', left: 2, next };
      break;
    case 'plenty': {
      const count = plentyFrom(state.bank);
      if (count === 0) throw new IllegalMove('The bank has nothing left.');
      if (countCards(move.take) !== count) throw new IllegalMove(`Choose ${count} resources.`);
      if (!canPay(state.bank, move.take)) throw new IllegalMove("The bank doesn't have those.");
      for (const resource of RESOURCES) {
        hand[resource] += move.take[resource];
        state.bank[resource] -= move.take[resource];
      }
      gained = move.take;
      break;
    }
    case 'monopoly': {
      const { resource } = move;
      const total = state.hands.reduce((sum, { [resource]: count }) => sum + count, 0);
      gained = { ...handOf(0), [resource]: total - hand[resource] };
      for (const other of state.hands) other[resource] = 0;
      hand[resource] = total;
      break;
    }
    default:
      playCustomCard(state, move, next, random);
      return;
  }
  addToLog(state, { type: 'play', seat, card: move.card, gained });
  if (move.card === 'knight') {
    updateLargestArmy(state, seat);
    startMovingRobber(state, next);
  }
}

/** Only for trying something out on a copy, so it must not use up real chance. */
const NO_CHANCE: Random = { int: () => 0, shuffle: (items) => [...items] };

/** Everyone who could hold a card that denies this one, as far as anyone can see. */
const couldDeny = (state: State) =>
  state.hands.flatMap((_, seat) =>
    seat !== state.turn && (state.cards?.held[seat]?.length ?? 0) > 0 ? [seat] : [],
  );

/** The card happens after all: nobody denied it. */
export function finishPlay(state: State, random: Random) {
  const { phase } = state;
  if (phase.name !== 'denying') throw new IllegalMove('There is no card to wait for.');
  state.phase = { name: phase.next };
  carryOut(state, phase.move, phase.next, random);
}

/** For the others, while a card waits to see whether anyone denies it. */
export function answerPlay(state: State, seat: number, type: 'deny' | 'allow', random: Random) {
  const { phase, turn } = state;
  if (phase.name !== 'denying' || seat === turn || !state.hands[seat]) {
    throw new IllegalMove('There is no card to answer now.');
  }
  if (type === 'allow') {
    if (!phase.passed.includes(seat)) phase.passed.push(seat);
    if (couldDeny(state).every((other) => phase.passed.includes(other))) finishPlay(state, random);
    return;
  }
  const { deck, held } = cardsIn(state, random);
  const mine = held[seat] as HeldCard[];
  const index = mine.findIndex(({ card }) => card === 'deny');
  if (index < 0) throw new IllegalMove("You don't have that card.");
  mine.splice(index, 1);
  const { card } = phase.move;
  deck.splice(random.int(deck.length + 1), 0, card);
  // Their one card for this turn is still used up.
  state.phase = { name: phase.next };
  addToLog(state, { type: 'deny', seat, other: turn, card });
}

/** Applies a card move of the player whose turn it is, to a state that may be changed. */
export function applyCardMove(
  state: State,
  seat: number,
  move: Exclude<CardMove, { type: 'deny' | 'allow' }>,
  random: Random,
) {
  const { deck, held } = cardsIn(state, random);
  const mine = held[seat] as HeldCard[];
  const hand = state.hands[seat] as Hand;
  if (move.type === 'take') {
    takeAsSpy(state, move.resource);
    return;
  }
  if (move.type === 'buy') {
    if (!canBuyCard(state, seat)) throw new IllegalMove("You can't buy a development card now.");
    for (const resource of RESOURCES) {
      hand[resource] -= CARD_COST[resource];
      state.bank[resource] += CARD_COST[resource];
    }
    mine.push({ card: deck.pop() as Card, isNew: true });
    addToLog(state, { type: 'buy', seat });
    return;
  }

  if (state.played) throw new IllegalMove('You can only play one development card each turn.');
  const { phase } = state;
  if (!canPlayCard(state, seat) || (phase.name !== 'rolling' && phase.name !== 'building')) {
    throw new IllegalMove("You can't play a card now.");
  }
  const index = mine.findIndex(({ card, isNew }) => card === move.card && !isNew);
  if (index < 0) throw new IllegalMove("You don't have that card, or you only just bought it.");
  mine.splice(index, 1);
  state.played = true;
  const next = phase.name;
  // Everyone knows whether such cards are in the game, so waiting gives nothing away.
  if ((state.deckCounts?.deny ?? 0) > 0 && couldDeny(state).length > 0) {
    // Whatever the rules forbid has to come out now, and not once the time is up.
    carryOut(structuredClone(state), move, next, NO_CHANCE);
    state.phase = { name: 'denying', move, next, passed: [] };
  } else carryOut(state, move, next, random);
}

/** Cards that are played by themselves, with nothing to choose first. */
export const isSimple = (card: Card): card is 'knight' | 'roads' | 'personal' | 'tax' | 'fleet' =>
  card === 'knight' ||
  card === 'roads' ||
  card === 'personal' ||
  card === 'tax' ||
  card === 'fleet';

/** Cards that count or are used at another time than the player's own turn. */
export const isPassive = (card: Card) => card === 'point' || card === 'deny';
