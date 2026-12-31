import type { CreationKind, Options } from '@vibey/engine';
import { isCreation } from '@vibey/engine';
import {
  centreOf,
  coastOf,
  type FixedPort,
  type Hex,
  type LandHex,
  layOut,
  type Port,
  portsThatFit,
  RESOURCES,
  type Resource,
  SIDES,
} from './map.ts';
import { MAPS, type MapPlan } from './maps.ts';

/** A map someone drew in the editor. Whatever they didn't fix is shuffled for every game. */
export interface CustomMap {
  players: { min: number; max: number };
  /** From top to bottom, and left to right in each row. */
  hexes: LandHex[];
  /** The fixed ones. The first saved maps don't have this. */
  ports?: FixedPort[];
  /** False when the map only has the fixed ports. */
  morePorts?: boolean;
}

/** The numbers a hex can have. */
export const NUMBERS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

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
const moved = ({ q, r }: { q: number; r: number }, by: { q: number; r: number }) => ({
  q: q + by.q,
  r: r + by.r,
});
export const inOrder = (hexes: LandHex[]) => hexes.toSorted((a, b) => a.r - b.r || a.q - b.q);

const isResource = (value: unknown) => RESOURCES.includes(value as Resource);

function parse(input: unknown): CustomMap | undefined {
  const { players, hexes, ports = [], morePorts } = (input ?? {}) as Record<string, unknown>;
  const { min, max } = (players ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(min) || !Number.isInteger(max)) return;
  const [fewest, most] = [min as number, max as number];
  if (fewest < PLAYERS.min || most > PLAYERS.max || fewest > most) return;
  if (!Array.isArray(hexes) || hexes.length > CANVAS.columns * CANVAS.rows) return;
  const land: LandHex[] = [];
  for (const hex of hexes) {
    const { q, r, terrain, token } = (hex ?? {}) as LandHex;
    if (!isOnCanvas({ q, r })) return;
    if (terrain !== 'any' && terrain !== 'desert' && !isResource(terrain)) return;
    if (token !== undefined && (terrain === 'desert' || !NUMBERS.includes(token))) return;
    if (land.some((other) => other.q === q && other.r === r)) return;
    land.push(token === undefined ? { q, r, terrain } : { q, r, terrain, token });
  }
  if (!Array.isArray(ports) || ports.length > land.length * SIDES.length) return;
  const fixed: FixedPort[] = [];
  for (const port of ports) {
    const { q, r, side, resource } = (port ?? {}) as FixedPort;
    if (resource !== null && !isResource(resource)) return;
    fixed.push({ q, r, side, resource });
  }
  if (portsThatFit(fixed, inOrder(land)).length < fixed.length) return;
  return {
    players: { min: fewest, max: most },
    hexes: inOrder(land),
    ports: fixed,
    morePorts: morePorts !== false,
  };
}

/**
 * A settlement takes its own corner and the 3 around it at most. So with this many corners there is
 * always a free one for the last settlement, wherever the others are.
 */
const cornersFor = (players: number) => 4 * (2 * players - 1) + 1;

function problems({ players, hexes }: CustomMap): string[] {
  const found: string[] = [];
  const missing = RESOURCES.filter((resource) =>
    hexes.every(({ terrain }) => terrain !== resource),
  );
  if (hexes.filter(({ terrain }) => terrain === 'any').length < missing.length) {
    found.push(
      missing.length === RESOURCES.length
        ? `Add at least ${RESOURCES.length} land hexes, so that every resource appears.`
        : `Every resource has to appear. Add these, or enough hexes of any resource: ${missing.join(', ')}.`,
    );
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
    ports: [],
    morePorts: true,
  },
  parse,
  problems,
};

/** The exact map a match was played on, moved to the middle of the editor's canvas. */
export function mapPlayed(
  { hexes, ports }: { hexes: Hex[]; ports: Port[] },
  players: CustomMap['players'],
): CustomMap | undefined {
  const fits = (by: { q: number; r: number }) => hexes.every((hex) => isOnCanvas(moved(hex, by)));
  const range = Array.from({ length: 4 * CANVAS.columns + 1 }, (_, i) => i - 2 * CANVAS.columns);
  const shifts = range.flatMap((r) => range.map((q) => ({ q, r }))).filter(fits);
  const middleOf = <T>(items: T[]) => items[Math.floor(items.length / 2)];
  const row = middleOf([...new Set(shifts.map(({ r }) => r))]);
  const by = middleOf(shifts.filter(({ r }) => r === row));
  if (!by) return;
  const coast = coastOf(hexes, layOut(hexes));
  return {
    players,
    hexes: inOrder(
      hexes.map(({ terrain, token, ...hex }) =>
        token === null ? { ...moved(hex, by), terrain } : { ...moved(hex, by), terrain, token },
      ),
    ),
    ports: ports.flatMap(({ edge, resource }) => {
      const place = coast.find((other) => other.edge === edge);
      return place ? [{ ...moved(place, by), side: place.side, resource }] : [];
    }),
    morePorts: false,
  };
}

/** One of each number, with 2 and 12 half as often. The likeliest come first, for small maps. */
const TOKENS = [5, 9, 4, 10, 6, 8, 3, 11, 2, 12, 5, 9, 4, 10, 6, 8, 3, 11];
/** Starts with sheep, which gets the second port of its own when there are enough. */
const PORTS: Resource[] = ['sheep', 'wood', 'brick', 'wheat', 'ore'];
/** The coast has about this many edges for each port, as on the regular map. */
const COAST_PER_PORT = 3.4;

const repeat = <T>(items: readonly T[], count: number) =>
  Array.from({ length: count }, (_, i) => items[i % items.length] as T);

/** What is left to shuffle, when these are the usual pieces and some are fixed already. */
function without<T>(usual: T[], fixed: T[]): T[] {
  const left = [...usual];
  for (const item of fixed) {
    const at = left.indexOf(item);
    if (at >= 0) left.splice(at, 1);
  }
  // Someone can fix more of one kind than usual, and then there are fewer of the others.
  return left.slice(0, Math.max(0, usual.length - fixed.length));
}

/** Works out everything the maker doesn't choose, in the same proportions as the built-in maps. */
function planFor(name: string, { players, hexes, ports = [], morePorts }: CustomMap): MapPlan {
  const terrains = { wood: 0, sheep: 0, wheat: 0, brick: 0, ore: 0, desert: 0 };
  const total = { ...terrains };
  for (const { terrain } of hexes) if (terrain !== 'any') total[terrain]++;
  for (const { terrain } of hexes) {
    if (terrain !== 'any') continue;
    // Evens out the resources, starting with whichever the fixed hexes have least of.
    const fewest = (['wood', 'sheep', 'wheat', 'brick', 'ore'] as const).reduce((best, resource) =>
      total[resource] < total[best] ? resource : best,
    );
    total[fewest]++;
    terrains[fewest]++;
  }
  const producing = hexes.filter(({ terrain }) => terrain !== 'desert').length;
  const coast = coastOf(hexes, layOut(hexes)).length;
  const usualPorts = Array.from({ length: Math.round(coast / COAST_PER_PORT) }, (_, i) =>
    i % 2 === 0 ? (PORTS[(i / 2) % PORTS.length] as Resource) : null,
  );
  return {
    name,
    players,
    land: hexes,
    terrains,
    tokens: without(
      repeat(TOKENS, producing),
      hexes.flatMap(({ token }) => token ?? []),
    ),
    ports:
      morePorts === false
        ? []
        : without(
            usualPorts,
            ports.map(({ resource }) => resource),
          ),
    fixedPorts: ports,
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
