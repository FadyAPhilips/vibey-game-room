import type { Card } from './cards.ts';
import type { Hand, Piece, State } from './index.ts';
import type { Hex, Resource } from './map.ts';
import { countEvent } from './stats.ts';
import type { Goods } from './trade.ts';

export type LogEvent =
  /** `choices` is how many cards the Merchant lets each seat choose, if any. */
  | { type: 'roll'; seat: number; dice: [number, number]; gains: Hand[]; choices?: number[] }
  | { type: 'build'; seat: number; piece: Piece }
  /** The hexes this player's road or building cleared of fog. */
  | { type: 'explore'; seat: number; hexes: Pick<Hex, 'terrain' | 'token'>[] }
  /** Chaos mode moved the numbers. */
  | { type: 'chaos'; seat: number }
  | { type: 'bank'; seat: number; give: Goods; get: Goods }
  | { type: 'trade'; seat: number; other: number; give: Goods; get: Goods }
  | { type: 'discard'; seat: number; count: number }
  /** The stolen resource is known only to the thief and the victim. Null for everyone else. */
  | { type: 'robber'; seat: number; victim: number | null; resource: Resource | null }
  /** The bank's cards are open, so everyone can see what the Rogue took. */
  | { type: 'rogue'; seat: number; victim: number | null; resource: Resource | null }
  | { type: 'merchant'; seat: number }
  /** What someone took from the Merchant's hex. */
  | { type: 'choose'; seat: number; cards: Hand }
  /** Reached the target, and has to stay ahead for a round. */
  | { type: 'king'; seat: number; points: number }
  | { type: 'dethroned'; seat: number }
  /** Someone now has the longest road or largest army, taken from another player if any. */
  | { type: 'award'; seat: number; award: 'road' | 'army'; from: number | null }
  /** Their road was cut, and nobody has the longest one now. */
  | { type: 'lost'; seat: number }
  | { type: 'buy'; seat: number }
  | { type: 'play'; seat: number; card: Card; gained: Hand | null }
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
  (state.log ?? []).map((entry) =>
    entry.type === 'robber' && seat !== entry.seat && seat !== entry.victim
      ? { ...entry, resource: null }
      : entry,
  );
