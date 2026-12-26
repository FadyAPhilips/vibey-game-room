import type { Options } from '@vibey/engine';
import type { Card } from './cards.ts';
import type { Hex, Resource } from './map.ts';

/** What a map is made of. Where everything goes is shuffled for every game. */
export interface MapPlan {
  name: string;
  players: { min: number; max: number };
  /** A drawing of the land, with # for each hex. Everything else is water. Each row is half a hex off. */
  shape: string[];
  terrains: Record<Hex['terrain'], number>;
  /** One for every hex that is not desert. */
  tokens: number[];
  ports: (Resource | null)[];
  cardsPerResource: number;
  deck: Record<Card, number>;
}

/** Shared by the maps of 22 hexes. */
const SMALL = {
  players: { min: 2, max: 4 },
  terrains: { wood: 4, sheep: 4, wheat: 5, brick: 4, ore: 4, desert: 1 },
  tokens: [2, 3, 3, 4, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12],
  ports: [null, null, null, null, 'wood', 'brick', 'sheep', 'wheat', 'ore'],
  cardsPerResource: 19,
  deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
} satisfies Omit<MapPlan, 'name' | 'shape'>;

/** In the order of the setup screen. Rooms save the position, so only add maps at the end. */
export const MAPS: [MapPlan, ...MapPlan[]] = [
  {
    name: 'Regular',
    players: { min: 2, max: 4 },
    shape: [
      '  # # #  ', //
      ' # # # # ',
      '# # # # #',
      ' # # # # ',
      '  # # #  ',
    ],
    terrains: { wood: 4, sheep: 4, wheat: 4, brick: 3, ore: 3, desert: 1 },
    tokens: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
    ports: [null, null, null, null, 'wood', 'brick', 'sheep', 'wheat', 'ore'],
    cardsPerResource: 19,
    deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
  },
  {
    name: 'Expanded',
    players: { min: 5, max: 6 },
    shape: [
      '   # # #   ',
      '  # # # #  ',
      ' # # # # # ',
      '# # # # # #',
      ' # # # # # ',
      '  # # # #  ',
      '   # # #   ',
    ],
    terrains: { wood: 6, sheep: 6, wheat: 6, brick: 5, ore: 5, desert: 2 },
    tokens: [
      2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12,
    ],
    ports: [null, null, null, null, null, 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore'],
    cardsPerResource: 24,
    deck: { knight: 20, point: 5, roads: 3, plenty: 3, monopoly: 3 },
  },
  {
    name: 'Lake',
    ...SMALL,
    shape: ['  # # # #  ', ' # # # # # ', '# # . . # #', ' # # # # # ', '  # # # #  '],
  },
  {
    name: 'Islands',
    ...SMALL,
    shape: [
      '# # # . # # ',
      ' # # # . # #',
      '# # # . # # ',
      ' . . . . . .',
      '. # # # # . ',
      ' . # # # . .',
    ],
  },
];

export const mapFrom = (options: Options): MapPlan => MAPS[Number(options.map)] ?? MAPS[0];
