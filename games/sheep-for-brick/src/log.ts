import type { Card } from './cards.ts';
import type { Hand, Piece, State } from './index.ts';
import type { Resource } from './map.ts';
import type { Goods } from './trade.ts';

export type LogEvent =
  | { type: 'roll'; seat: number; dice: [number, number]; gains: Hand[] }
  | { type: 'build'; seat: number; piece: Piece }
  | { type: 'bank'; seat: number; give: Goods; get: Goods }
  | { type: 'trade'; seat: number; other: number; give: Goods; get: Goods }
  | { type: 'discard'; seat: number; count: number }
  /** The stolen resource is known only to the thief and the victim. Null for everyone else. */
  | { type: 'robber'; seat: number; victim: number | null; resource: Resource | null }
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
