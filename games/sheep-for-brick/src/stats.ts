import type { StatInfo } from '@vibey/engine';
import { roadLengthOf } from './awards.ts';
import type { State } from './index.ts';
import type { LogEvent } from './log.ts';
import { countCards } from './robber.ts';

export const STATS = [
  { id: 'roads', name: 'Roads built', show: 'total' },
  { id: 'settlements', name: 'Settlements built', show: 'total' },
  { id: 'cities', name: 'Cities built', show: 'total' },
  { id: 'road', name: 'Longest road', show: 'best' },
  { id: 'cards', name: 'Cards from rolls', show: 'total' },
  { id: 'trades', name: 'Trades with players', show: 'total' },
  { id: 'knights', name: 'Knights played', show: 'total' },
  { id: 'stolen', name: 'Cards stolen', show: 'total' },
  { id: 'robbed', name: 'Lost to the robber', show: 'total' },
  { id: 'missed', name: 'Lost to a blocked hex', show: 'total' },
  { id: 'sevens', name: 'Sevens rolled', show: 'total' },
] as const satisfies StatInfo[];

/** What is counted while playing. The rest can be read from the final position. */
export type Tally = Record<
  'roads' | 'settlements' | 'cities' | 'cards' | 'trades' | 'stolen' | 'robbed' | 'sevens',
  number
> & {
  /** Cards a roll would have given without the robber or Rogue. Older matches didn't count them. */
  missed?: number;
};

export const newTally = (): Tally => ({
  roads: 0,
  settlements: 0,
  cities: 0,
  cards: 0,
  trades: 0,
  stolen: 0,
  robbed: 0,
  missed: 0,
  sevens: 0,
});

const BUILT = { road: 'roads', settlement: 'settlements', city: 'cities' } as const;

/** Counts something that just happened. The log itself drops older entries. */
export function countEvent({ tallies }: State, event: LogEvent) {
  const add = (seat: number, what: Exclude<keyof Tally, 'missed'>, count = 1) => {
    const tally = tallies?.[seat];
    if (tally) tally[what] += count;
  };
  switch (event.type) {
    case 'build':
      add(event.seat, BUILT[event.piece]);
      break;
    case 'roll':
      if (event.dice[0] + event.dice[1] === 7) add(event.seat, 'sevens');
      for (const [seat, gain] of event.gains.entries()) add(seat, 'cards', countCards(gain));
      break;
    case 'choose':
      add(event.seat, 'cards', countCards(event.cards));
      break;
    case 'trade':
      add(event.seat, 'trades');
      add(event.other, 'trades');
      break;
    case 'robber':
      if (event.victim === null || event.resource === null) break;
      add(event.seat, 'stolen');
      add(event.victim, 'robbed');
  }
}

/** Counts what each seat would have got from hexes that were blocked. */
export function countMissed({ tallies }: State, missed: number[]) {
  for (const [seat, tally] of tallies?.entries() ?? []) {
    if (tally.missed !== undefined) tally.missed += missed[seat] ?? 0;
  }
}

export const statsFor = (state: State): Record<string, number>[] =>
  state.hands.map((_, seat) => ({
    ...state.tallies?.[seat],
    road: roadLengthOf(state, seat),
    knights: state.knights?.[seat] ?? 0,
  }));
