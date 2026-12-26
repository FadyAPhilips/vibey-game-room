import type { CreationKind, Options } from '@vibey/engine';
import { isCreation } from '@vibey/engine';
import { centreOf, coastOf, type LandHex, layOut, RESOURCES, type Resource } from './map.ts';
import { MAPS, type MapPlan } from './maps.ts';

/** A map someone drew in the editor. Resources, numbers and ports are shuffled for every game. */
export interface CustomMap {
  players: { min: number; max: number };
  /** From top to bottom, and left to right in each row. */
  hexes: LandHex[];
}

/** How many hexes fit in the editor. Every second row sits half a hex to the right. */
export const CANVAS = { columns: 11, rows: 9 };
export const PLAYERS = { min: 2, max: 8 };

export const placeOf = (column: number, row: number) => ({
  q: (2 * column + (row % 2) - row) / 2,
  r: row,
});
const isOnCanvas = ({ q, r }: { q: number; r: number }) => {
  if (!Number.isInteger(q) || !Number.isInteger(r) || r < 0 || r >= CANVAS.rows) return false;
  const column = (centreOf({ q, r }).x - (r % 2)) / 2;
  return column >= 0 && column < CANVAS.columns;
};
export const inOrder = (hexes: LandHex[]) => hexes.toSorted((a, b) => a.r - b.r || a.q - b.q);

function parse(input: unknown): CustomMap | undefined {
  const { players, hexes } = (input ?? {}) as Record<string, unknown>;
  const { min, max } = (players ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(min) || !Number.isInteger(max)) return;
  const [fewest, most] = [min as number, max as number];
  if (fewest < PLAYERS.min || most > PLAYERS.max || fewest > most) return;
  if (!Array.isArray(hexes) || hexes.length > CANVAS.columns * CANVAS.rows) return;
  const land: LandHex[] = [];
  for (const hex of hexes) {
    const { q, r, terrain } = (hex ?? {}) as LandHex;
    if (!isOnCanvas({ q, r }) || (terrain !== 'any' && terrain !== 'desert')) return;
    if (land.some((other) => other.q === q && other.r === r)) return;
    land.push({ q, r, terrain });
  }
  return { players: { min: fewest, max: most }, hexes: inOrder(land) };
}

/**
 * A settlement takes its own corner and the 3 around it at most. So with this many corners there is
 * always a free one for the last settlement, wherever the others are.
 */
const cornersFor = (players: number) => 4 * (2 * players - 1) + 1;

function problems({ players, hexes }: CustomMap): string[] {
  const found: string[] = [];
  if (hexes.filter(({ terrain }) => terrain === 'any').length < RESOURCES.length) {
    found.push(`Add at least ${RESOURCES.length} land hexes, so that every resource appears.`);
  }
  if (layOut(hexes).corners.length < cornersFor(players.max)) {
    found.push(
      `There isn't room for ${players.max} players to start. Add land, or lower the number of players.`,
    );
  }
  return found;
}

export const CUSTOM_MAPS: CreationKind<CustomMap> = {
  name: 'map',
  blank: {
    players: { min: 2, max: 4 },
    hexes: MAPS[0].land.map(({ q, r, terrain }) => ({ q: q + 2, r: r + 2, terrain })),
  },
  parse,
  problems,
};

/** One of each number, with 2 and 12 half as often. The likeliest come first, for small maps. */
const TOKENS = [5, 9, 4, 10, 6, 8, 3, 11, 2, 12, 5, 9, 4, 10, 6, 8, 3, 11];
/** Starts with sheep, which gets the second port of its own when there are enough. */
const PORTS: Resource[] = ['sheep', 'wood', 'brick', 'wheat', 'ore'];
/** The coast has about this many edges for each port, as on the regular map. */
const COAST_PER_PORT = 3.4;

const repeat = <T>(items: readonly T[], count: number) =>
  Array.from({ length: count }, (_, i) => items[i % items.length] as T);

/** Works out everything the maker doesn't choose, in the same proportions as the built-in maps. */
function planFor(name: string, { players, hexes }: CustomMap): MapPlan {
  const producing = hexes.filter(({ terrain }) => terrain === 'any').length;
  const terrains = { wood: 0, sheep: 0, wheat: 0, brick: 0, ore: 0, desert: 0 };
  for (const resource of repeat(['wood', 'sheep', 'wheat', 'brick', 'ore'] as const, producing)) {
    terrains[resource]++;
  }
  const coast = coastOf(hexes, layOut(hexes)).length;
  const ports = Array.from({ length: Math.round(coast / COAST_PER_PORT) }, (_, i) =>
    i % 2 === 0 ? (PORTS[(i / 2) % PORTS.length] as Resource) : null,
  );
  return {
    name,
    players,
    land: hexes,
    terrains,
    tokens: repeat(TOKENS, producing),
    ports,
    ...cardsFor(players.max),
  };
}

function cardsFor(players: number): Pick<MapPlan, 'cardsPerResource' | 'deck'> {
  if (players > 6) {
    return {
      cardsPerResource: 29,
      deck: { knight: 26, point: 5, roads: 4, plenty: 4, monopoly: 4 },
    };
  }
  const { cardsPerResource, deck } = MAPS[players > 4 ? 1 : 0] as MapPlan;
  return { cardsPerResource, deck };
}

const customFrom = ({ map }: Options) =>
  isCreation(map) ? { name: map.name, data: map.data as CustomMap } : undefined;

export function mapFrom(options: Options): MapPlan {
  const custom = customFrom(options);
  return custom ? planFor(custom.name, custom.data) : (MAPS[Number(options.map)] ?? MAPS[0]);
}

export const playersFor = (options: Options) =>
  customFrom(options)?.data.players ?? mapFrom(options).players;
