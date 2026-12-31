import type { Countdown, Random } from '@vibey/engine';
import type { Hand, Move, Piece, State } from './index.ts';
import { RESOURCES } from './map.ts';
import { merchantSpotsFor } from './merchant.ts';
import { orderOf } from './opening.ts';
import { cardsOf, targetsFor } from './robber.ts';
import { rogueSpotsFor } from './rogue.ts';

/** Quick steps have their own time, however long a turn may last. */
const ROLL_SECONDS = 10;
const CHOICE_SECONDS = 30;
/** The first player to place has had no time to look at the map while others did. */
const FIRST_LOOK_SECONDS = 60;
/** To deny a card someone just played. It is short, because the whole table waits. */
const DENY_SECONDS = 5;

/** Doing something gives the turn more time, up to a limit. */
const ACTION_BONUS = 20;
const CARD_BONUS = 40;
const MOST_BONUS = 120;

export function addTime(state: State, action: 'build' | 'buy' | 'trade' | 'card') {
  const seconds = action === 'card' ? CARD_BONUS : ACTION_BONUS;
  state.bonusSeconds = Math.min(MOST_BONUS, (state.bonusSeconds ?? 0) + seconds);
}

/**
 * The turn starts after rolling, and waits while someone discards, chooses cards, moves the robber or
 * places free roads. Rolling waits in the same way when a card is played first.
 */
export function countdownsFor(state: State): Countdown[] {
  const { phase, turn, turnsTaken = 0, turnSeconds, bonusSeconds = 0 } = state;
  const deny = { id: 'denying', seconds: DENY_SECONDS };
  // This one is needed even without a turn timer, or the game would wait for ever.
  if (!turnSeconds) return phase.name === 'denying' ? [deny] : [];
  const roll = { id: 'roll', seconds: ROLL_SECONDS };
  const own = { id: `turn-${turnsTaken}`, seconds: turnSeconds, bonus: bonusSeconds };
  switch (phase.name) {
    case 'voting':
      return [{ id: `vote-${phase.round}`, seconds: CHOICE_SECONDS }];
    case 'placing': {
      const isFirst = phase.round === 1 && turn === orderOf(state)[0];
      const seconds = turnSeconds + (isFirst ? FIRST_LOOK_SECONDS : 0);
      return [{ id: `place-${phase.round}-${turn}`, seconds }];
    }
    case 'moving':
      return [{ id: `move-${turn}`, seconds: CHOICE_SECONDS }];
    case 'rolling':
      return [roll];
    case 'building':
      return [own];
    case 'denying':
      return [phase.next === 'rolling' ? roll : own, deny];
    case 'discarding':
      return [own, { id: phase.name, seconds: CHOICE_SECONDS }];
    default:
      return [phase.next === 'rolling' ? roll : own, { id: phase.name, seconds: CHOICE_SECONDS }];
  }
}

const pick = <T>(items: readonly T[], random: Random) => items[random.int(items.length)] as T;

/** What the player whose turn it is has to do next, chosen at random where the rules demand a choice. */
export function forcedMove(state: State, spots: Record<Piece, number[]>, random: Random): Move {
  const { phase } = state;
  switch (phase.name) {
    case 'moving':
      return { type: 'keep' };
    case 'rolling':
      return { type: 'roll' };
    case 'robbing': {
      const targets = targetsFor(state);
      if (targets.length === 0) {
        const spots = merchantSpotsFor(state);
        return spots.length > 0
          ? { type: 'merchant', hex: pick(spots, random) }
          : { type: 'rogue', hex: pick(rogueSpotsFor(state), random) };
      }
      const { hex, victims } = pick(targets, random);
      return { type: 'robber', hex, victim: victims.length > 0 ? pick(victims, random) : null };
    }
    case 'spying':
      return { type: 'take', resource: pick(cardsOf(state.hands[phase.victim] as Hand), random) };
    case 'placing':
      if (phase.settlement === null) {
        return { type: 'settlement', corner: pick(spots.settlement, random) };
      }
      return { type: 'road', edge: pick(spots.road, random) };
    case 'roads':
      return { type: 'road', edge: pick(spots.road, random) };
    default:
      return { type: 'end' };
  }
}

export function randomCards(hand: Hand, count: number, random: Random): Hand {
  const cards = random.shuffle(cardsOf(hand)).slice(0, count);
  const countOf = (resource: string) => cards.filter((card) => card === resource).length;
  return Object.fromEntries(RESOURCES.map((r) => [r, countOf(r)])) as Hand;
}
