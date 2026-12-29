import type { OriginalCard } from './deck.ts';
import type { FixedPort, Hex, LandHex, Resource } from './map.ts';

/** What a map is made of. Everything that isn't fixed is shuffled for every game. */
export interface MapPlan {
  name: string;
  players: { min: number; max: number };
  land: LandHex[];
  /** For the hexes of any terrain. */
  terrains: Record<Hex['terrain'], number>;
  /** One for every hex that isn't desert and has no fixed number. */
  tokens: number[];
  /** The ports to shuffle. */
  ports: (Resource | null)[];
  fixedPorts?: FixedPort[];
  cardsPerResource: number;
  /** Without our own cards. */
  deck: Record<OriginalCard, number>;
}

/** Reads a drawing, with # for land and . for water. Each row is half a hex off the last. */
function drawLand(rows: string[]): LandHex[] {
  // Which of the two ways the rows are offset does not matter, as long as positions are whole.
  const shift = (rows[0]?.search(/[#.]/) ?? 0) % 2;
  return rows.flatMap((row, r) =>
    [...row].flatMap((mark, x) =>
      mark === '#' ? [{ q: (x - shift - r) / 2, r, terrain: 'any' as const }] : [],
    ),
  );
}

/** Shared by the maps of 22 hexes. */
const SMALL = {
  players: { min: 2, max: 4 },
  terrains: { wood: 4, sheep: 4, wheat: 5, brick: 4, ore: 4, desert: 1 },
  tokens: [2, 3, 3, 4, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12],
  ports: [null, null, null, null, 'wood', 'brick', 'sheep', 'wheat', 'ore'],
  cardsPerResource: 19,
  deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
} satisfies Omit<MapPlan, 'name' | 'land'>;

/** In the order of the setup screen. Rooms save the position, so only add maps at the end. */
export const MAPS: [MapPlan, ...MapPlan[]] = [
  {
    name: 'Regular',
    players: { min: 2, max: 4 },
    land: drawLand([
      '  # # #  ', //
      ' # # # # ',
      '# # # # #',
      ' # # # # ',
      '  # # #  ',
    ]),
    terrains: { wood: 4, sheep: 4, wheat: 4, brick: 3, ore: 3, desert: 1 },
    tokens: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
    ports: [null, null, null, null, 'wood', 'brick', 'sheep', 'wheat', 'ore'],
    cardsPerResource: 19,
    deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 },
  },
  {
    name: 'Expanded',
    players: { min: 5, max: 6 },
    land: drawLand([
      '   # # #   ',
      '  # # # #  ',
      ' # # # # # ',
      '# # # # # #',
      ' # # # # # ',
      '  # # # #  ',
      '   # # #   ',
    ]),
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
    land: drawLand(['  # # # #  ', ' # # # # # ', '# # . . # #', ' # # # # # ', '  # # # #  ']),
  },
  {
    name: 'Islands',
    ...SMALL,
    land: drawLand([
      '# # # . # # ',
      ' # # # . # #',
      '# # # . # # ',
      ' . . . . . .',
      '. # # # # . ',
      ' . # # # . .',
    ]),
  },
];
