import { IllegalMove, type Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { addToLog } from './log.ts';
import { RESOURCES } from './map.ts';

/** Everything that can be traded. Catch-up tokens stand for no resource, and can't be built with. */
export const GOODS = [...RESOURCES, 'token'] as const;
export type Good = (typeof GOODS)[number];
/** Resources, and tokens if there are any. */
export type Goods = Hand & { token?: number };

export const describeGood = (count: number, good: Good) =>
  `${count} ${good === 'token' && count !== 1 ? 'tokens' : good}`;

/** What a player has to trade. */
export const goodsOf = ({ hands, tokens }: State, seat: number) => ({
  ...(hands[seat] as Hand),
  token: tokens?.[seat] ?? 0,
});

export function addTokens(state: State, seat: number, count: number) {
  if (count === 0) return;
  state.tokens ??= state.hands.map(() => 0);
  state.tokens[seat] = (state.tokens[seat] ?? 0) + count;
}

/** Cards changing hands, as seen by the player whose turn it is. */
export interface Terms {
  give: Goods;
  get: Goods;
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

export function parseHand(input: unknown): Hand | undefined {
  const hand = {} as Hand;
  for (const resource of RESOURCES) {
    const count = (input as Partial<Hand> | null)?.[resource];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return;
    hand[resource] = count;
  }
  return hand;
}

function parseGoods(input: unknown): Goods | undefined {
  const hand = parseHand(input);
  const { token = 0 } = (input ?? {}) as { token?: unknown };
  if (typeof token !== 'number' || !Number.isInteger(token) || token < 0) return;
  return hand && token > 0 ? { ...hand, token } : hand;
}

function parseTerms(input: unknown): Terms | undefined {
  const { give, get } = (input ?? {}) as Record<string, unknown>;
  const [giving, getting] = [parseGoods(give), parseGoods(get)];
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

export const canPay = (goods: Goods | undefined, cost: Goods) =>
  GOODS.every((good) => (goods?.[good] ?? 0) >= (cost[good] ?? 0));

/** Both sides must give something, and never the same thing. */
export const isFairTrade = ({ give, get }: Terms) =>
  GOODS.some((good) => give[good]) &&
  GOODS.some((good) => get[good]) &&
  GOODS.every((good) => !give[good] || !get[good]);

/** Seats that have not answered the open offer. */
export const waitingFor = ({ offer, turn }: Pick<State, 'offer' | 'turn'>) =>
  offer ? offer.replies.flatMap((reply, seat) => (reply || seat === turn ? [] : [seat])) : [];

function checkTerms(state: State, other: number | null, terms: Terms) {
  if (!isFairTrade(terms)) {
    throw new IllegalMove('Both sides must give something, and not the same thing.');
  }
  if (!canPay(goodsOf(state, state.turn), terms.give)) {
    throw new IllegalMove("The player whose turn it is doesn't have those cards.");
  }
  if (other !== null && !canPay(goodsOf(state, other), terms.get)) {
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
  const tokens = (terms.get.token ?? 0) - (terms.give.token ?? 0);
  addTokens(state, state.turn, tokens);
  addTokens(state, other, -tokens);
  state.offer = null;
  addToLog(state, { type: 'trade', seat: state.turn, other, ...terms });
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
