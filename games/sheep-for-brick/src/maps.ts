import type { Options } from '@vibey/engine';
import type { Card } from './cards.ts';
import type { Hex, Resource } from './map.ts';

/** What a map is made of. Where everything goes is shuffled for every game. */
export interface MapPlan {
  name: string;
  players: { min: number; max: number };
  /** Hexes in each row, from top to bottom. */
  rows: number[];
  terrains: Record<Hex['terrain'], number>;
  /** One for every hex that is not desert. */
  tokens: number[];
  ports: (Resource | null)[];
  /** How many edges along the coast from each port to the next. Together they go all the way round. */
  portGaps: number[];
  cardsPerResource: number;
  deck: Record<Card, number>;
}

/** In the order of the setup screen. Rooms save the position, so only add maps at the end. */
export const MAPS: [MapPlan, ...MapPlan[]] = [
  {
    name: 'Regular',
    players: { min: 2, max: 4 },
    rows: [3, 4, 5, 4, 3],
    terrains: { wood: 4, sheep: 4, wheat: 4, brick: 3, ore: 3, desert: 1 },
    tokens: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
    ports: [null, null, null, null, 'wood', 'brick', 'sheep', 'wheat', 'ore'],
    portGaps: [3, 3, 4, 3, 3, 4, 3, 3, 4],
    cardsPerResource: 19,
    deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
  },
  {
    name: 'Expanded',
    players: { min: 5, max: 6 },
    rows: [3, 4, 5, 6, 5, 4, 3],
    terrains: { wood: 6, sheep: 6, wheat: 6, brick: 5, ore: 5, desert: 2 },
    tokens: [
      2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12,
    ],
    ports: [null, null, null, null, null, 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore'],
    portGaps: [3, 4, 3, 4, 3, 4, 3, 4, 3, 4, 3],
    cardsPerResource: 24,
    deck: { knight: 20, point: 5, roads: 3, plenty: 3, monopoly: 3 },
  },
];

export const mapFrom = (options: Options): MapPlan => MAPS[Number(options.map)] ?? MAPS[0];
