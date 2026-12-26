import { IllegalMove, type Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { RESOURCES } from './map.ts';

/** Cards changing hands, as seen by the player whose turn it is. */
export interface Terms {
  give: Hand;
  get: Hand;
}

/**
 * An offer never changes, and each player answers it once. So nobody can agree to something that
 * changed a moment before they clicked.
 */
export interface Offer extends Terms {
  id: number;
  /** By seat. Null until they answer. A counter is a suggested change to the terms. */
  replies: (Reply | null)[];
}

export type Reply = { type: 'accept' } | { type: 'decline' } | { type: 'counter'; terms: Terms };

export type TradeMove =
  | { type: 'offer'; terms: Terms }
  | { type: 'reply'; offer: number; reply: Reply }
  /** Trades with a player who accepted or suggested a change. */
  | { type: 'deal'; offer: number; seat: number }
  | { type: 'cancel'; offer: number };

export interface Trade extends Terms {
  /** Whose turn it was, and whom they traded with. */
  seats: [number, number];
}

export function parseHand(input: unknown): Hand | undefined {
  const hand = {} as Hand;
  for (const resource of RESOURCES) {
    const count = (input as Partial<Hand> | null)?.[resource];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return;
    hand[resource] = count;
  }
  return hand;
}

function parseTerms(input: unknown): Terms | undefined {
  const { give, get } = (input ?? {}) as Record<string, unknown>;
  const [giving, getting] = [parseHand(give), parseHand(get)];
  return giving && getting && { give: giving, get: getting };
}

function parseReply(input: unknown): Reply | undefined {
  const { type, terms } = (input ?? {}) as Record<string, unknown>;
  if (type === 'accept' || type === 'decline') return { type };
  const suggested = type === 'counter' && parseTerms(terms);
  if (suggested) return { type: 'counter', terms: suggested };
}

export function parseTradeMove(input: unknown): TradeMove | undefined {
  const { type, offer, seat, ...rest } = (input ?? {}) as Record<string, unknown>;
  if (type === 'offer') {
    const terms = parseTerms(rest.terms);
    return terms && { type, terms };
  }
  if (typeof offer !== 'number') return;
  if (type === 'cancel') return { type, offer };
  if (type === 'deal' && typeof seat === 'number') return { type, offer, seat };
  const reply = type === 'reply' && parseReply(rest.reply);
  if (reply) return { type: 'reply', offer, reply };
}

export const canPay = (hand: Hand | undefined, cost: Hand) =>
  RESOURCES.every((resource) => (hand?.[resource] ?? 0) >= cost[resource]);

/** Both sides must give something, and never the same resource. */
export const isFairTrade = ({ give, get }: Terms) =>
  RESOURCES.some((r) => give[r] > 0) &&
  RESOURCES.some((r) => get[r] > 0) &&
  RESOURCES.every((r) => give[r] === 0 || get[r] === 0);

/** Seats that have not answered the open offer. */
export const waitingFor = ({ offer, turn }: Pick<State, 'offer' | 'turn'>) =>
  offer ? offer.replies.flatMap((reply, seat) => (reply || seat === turn ? [] : [seat])) : [];

function checkTerms(state: State, other: number | null, terms: Terms) {
  if (!isFairTrade(terms)) {
    throw new IllegalMove('Both sides must give something, and not the same resource.');
  }
  if (!canPay(state.hands[state.turn], terms.give)) {
    throw new IllegalMove("The player whose turn it is doesn't have those cards.");
  }
  if (other !== null && !canPay(state.hands[other], terms.get)) {
    throw new IllegalMove("You don't have those cards.");
  }
}

function trade(state: State, other: number, terms: Terms) {
  checkTerms(state, other, terms);
  const [mine, theirs] = [state.hands[state.turn] as Hand, state.hands[other] as Hand];
  for (const resource of RESOURCES) {
    const change = terms.get[resource] - terms.give[resource];
    mine[resource] += change;
    theirs[resource] -= change;
  }
  state.offer = null;
  state.lastTrade = { ...terms, seats: [state.turn, other] };
}

/** Applies a trade move to a state that may be changed. */
export function applyTradeMove(state: State, seat: number, move: TradeMove, random: Random) {
  if ((move.type === 'reply') === (seat === state.turn)) {
    throw new IllegalMove(
      move.type === 'reply' ? "You can't answer your own offer." : "It isn't your turn.",
    );
  }
  if (move.type === 'offer') {
    if (state.phase.name !== 'building') throw new IllegalMove("You can't trade now.");
    checkTerms(state, null, move.terms);
    state.offer = {
      ...move.terms,
      id: random.int(2 ** 32),
      replies: state.hands.map(() => null),
    };
    return;
  }

  const { offer } = state;
  if (!offer || offer.id !== move.offer) throw new IllegalMove('That offer is no longer open.');
  if (move.type === 'cancel') {
    state.offer = null;
  } else if (move.type === 'deal') {
    const reply = offer.replies[move.seat];
    if (!reply || reply.type === 'decline') {
      throw new IllegalMove("That player hasn't agreed to trade.");
    }
    trade(state, move.seat, reply.type === 'counter' ? reply.terms : offer);
  } else {
    const { reply } = move;
    if (reply.type === 'accept') checkTerms(state, seat, offer);
    if (reply.type === 'counter') checkTerms(state, seat, reply.terms);
    // With two players there is nobody else to choose, so accepting completes the trade.
    if (reply.type === 'accept' && state.hands.length === 2) trade(state, seat, offer);
    else offer.replies[seat] = reply;
  }
}
