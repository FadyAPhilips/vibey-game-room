import { answererOf, type State as DibsState, dibs } from '@vibey/dibs';
import { cardOf, districtsOf, isAction, isPlace } from '@vibey/dibs/cards';
import { suggestPayment } from '@vibey/dibs/payment';
import { bestDistrict, rentOf } from '@vibey/dibs/piles';
import { createRandom, type Game, playMove } from '@vibey/engine';

/** The same numbers every time. */
export function fixedRandom(seed: number) {
  let last = seed;
  return createRandom((max) => {
    last = (last * 48271) % 2147483647;
    return last % max;
  });
}

/** Plays like a hurried person: places first, then rent, and money when nothing else is left. */
function dibsMove(state: DibsState) {
  const seat = dibs.active(state)[0] as number;
  const { hand, pending, piles, playsLeft, banks } = dibs.viewFor(state, seat);
  const mine = piles[seat] ?? [];
  if (pending) {
    const target = pending.open.find((one) => answererOf(pending, one) === seat)?.seat;
    if (pending.effect.type !== 'charge' || target !== seat) {
      return { seat, move: { type: 'accept', target } };
    }
    const cards = suggestPayment(banks[seat] ?? [], mine, pending.effect.amount);
    return { seat, move: { type: 'pay', cards } };
  }
  const place = hand.find(isPlace);
  if (playsLeft === 0 || hand.length === 0) {
    return { seat, move: { type: 'end', discards: hand.slice(7) } };
  }
  if (place !== undefined) {
    const district = bestDistrict(mine, place);
    return { seat, move: { type: 'place', card: place, district } };
  }
  for (const card of hand) {
    if (isAction(card, 'fresh') || isAction(card, 'party')) {
      return { seat, move: { type: 'play', card } };
    }
    const about = cardOf(card);
    const from = mine.find((pile) => districtsOf(card).includes(pile.district) && rentOf(pile));
    if (about.type === 'rent' && from) {
      const target = (seat + 1) % piles.length;
      return { seat, move: { type: 'play', card, district: from.district, target } };
    }
  }
  return { seat, move: { type: 'bank', card: hand[0] } };
}

/** A move the rules allow, for games where letting the time run out isn't enough. */
function moveFor(game: Game, state: unknown): { seat: number; move: unknown } | undefined {
  const seat = (game.turn ?? game.active)(state)[0] as number;
  const view = game.viewFor(state, seat);
  if (game.id === 'tic-tac-toe') {
    return { seat, move: { cell: (view as { cells: unknown[] }).cells.indexOf(null) } };
  }
  if (game.id === 'dibs') return dibsMove(state as DibsState);
  if (game.id === 'moja') {
    const { playable, color, counts } = view as {
      playable: number[];
      color: string;
      counts: number[];
    };
    const target = (seat + 1) % counts.length;
    if (playable.length > 0) {
      return { seat, move: { type: 'play', card: playable[0], color, target } };
    }
  }
}

/** Plays a match on by itself, until it ends or this many things have happened. */
export function playOn(game: Game, start: unknown, steps: number, seed = 1) {
  const random = fixedRandom(seed);
  let state = start;
  for (let i = 0; i < steps && !game.winners(state); i++) {
    const next = moveFor(game, state);
    if (next) state = playMove(game, state, next.seat, next.move, random);
    else if (game.timeUp) state = game.timeUp(state, random);
    else throw new Error(`Add a way to play ${game.name} here.`);
  }
  return state;
}
