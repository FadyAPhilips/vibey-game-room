import type { Card } from './deck.ts';
import type { Hand, Piece, State } from './index.ts';
import type { Hex, Resource } from './map.ts';
import { countEvent } from './stats.ts';
import type { Goods } from './trade.ts';

export type LogEvent =
  /**
   * `choices` is how many cards the Merchant lets each seat choose, if any. `by` is the development
   * card that made this roll, if it wasn't the usual one.
   */
  | {
      type: 'roll';
      seat: number;
      dice: [number, number];
      gains: Hand[];
      choices?: number[];
      by?: 'personal' | 'loaded';
    }
  | { type: 'build'; seat: number; piece: Piece }
  /** This seat's vote decided on a new map. */
  | { type: 'reshuffle'; seat: number }
  /** Moved a starting road. */
  | { type: 'moved'; seat: number }
  /** The hexes this player's road or building cleared of fog. */
  | { type: 'explore'; seat: number; hexes: Pick<Hex, 'terrain' | 'token'>[] }
  /** Chaos mode moved the numbers. */
  | { type: 'chaos'; seat: number }
  | { type: 'bank'; seat: number; give: Goods; get: Goods }
  | { type: 'trade'; seat: number; other: number; give: Goods; get: Goods }
  | { type: 'discard'; seat: number; count: number }
  /** Lost tokens on a 7. */
  | { type: 'spoil'; seat: number; count: number }
  /** The stolen resource is known only to the thief and the victim. Null for everyone else. */
  | { type: 'robber'; seat: number; victim: number | null; resource: Resource | null }
  /** The bank's cards are open, so everyone can see what the Rogue took. */
  | {
      type: 'rogue';
      seat: number;
      victim: number | null;
      resource: Resource | null;
      /** Whether a knight moved it, instead of the Rogue itself. */
      isSent?: boolean;
    }
  | { type: 'merchant'; seat: number }
  /** What someone took from the Merchant's hex. */
  | { type: 'choose'; seat: number; cards: Hand }
  /** Reached the target, and has to stay ahead for a round. */
  | { type: 'king'; seat: number; points: number }
  | { type: 'dethroned'; seat: number }
  /** With king of the hill, showed secret points that made for a tie, or beat the king. */
  | { type: 'reveal'; seat: number; count: number; points: number }
  /** Someone now has the longest road or largest army, taken from another player if any. */
  | { type: 'award'; seat: number; award: 'road' | 'army'; from: number | null }
  /** Their road was cut, and nobody has the longest one now. */
  | { type: 'lost'; seat: number }
  | { type: 'buy'; seat: number }
  | { type: 'play'; seat: number; card: Card; gained: Hand | null }
  /** This seat cancelled a card of the other. */
  | { type: 'deny'; seat: number; other: number; card: Card }
  /** Like stolen resources, only the two players know which card it was. */
  | { type: 'thief'; seat: number; victim: number; card: Card | null }
  | { type: 'spy'; seat: number; victim: number; resource: Resource | null }
  | { type: 'tax'; seat: number; taken: { seat: number; resource: Resource | null }[] }
  | { type: 'demolish'; seat: number; victim: number; piece: 'road' | 'city' }
  | {
      type: 'festival';
      seat: number;
      terrain: Hex['terrain'];
      gains: Hand[];
      choices?: number[];
    }
  /** The two hexes as they were before their numbers were swapped. */
  | { type: 'survey'; seat: number; hexes: Pick<Hex, 'terrain' | 'token'>[] }
  | { type: 'masquerade'; seat: number; victim: number }
  /** A 7 during a gentle start. */
  | { type: 'gentle'; seat: number }
  /** Everywhere the robber could go is protected. */
  | { type: 'stuck'; seat: number }
  | { type: 'timeout'; seat: number }
  | { type: 'win'; seat: number };

export type LogEntry = LogEvent & { id: number };

/** Older entries are dropped, because the whole log is saved and sent after every move. */
const MAX_ENTRIES = 200;

export function addToLog(state: State, event: LogEvent) {
  countEvent(state, event);
  const log = state.log ?? [];
  state.log = [...log, { ...event, id: (log.at(-1)?.id ?? 0) + 1 }].slice(-MAX_ENTRIES);
}

/** The log as this seat may see it. */
export const logFor = (state: State, seat: number): LogEntry[] =>
  (state.log ?? []).map((entry) => {
    if (seat === entry.seat) return entry;
    switch (entry.type) {
      case 'robber':
      case 'spy':
        return seat === entry.victim ? entry : { ...entry, resource: null };
      case 'thief':
        return seat === entry.victim ? entry : { ...entry, card: null };
      case 'tax':
        return {
          ...entry,
          taken: entry.taken.map((one) => (one.seat === seat ? one : { ...one, resource: null })),
        };
      default:
        return entry;
    }
  });
