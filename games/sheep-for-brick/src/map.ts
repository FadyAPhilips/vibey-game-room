import type { Random } from '@vibey/engine';
import type { MapPlan } from './maps.ts';

export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];

/** Where a hex sits: q counts to the right along a row, and r counts rows downwards. */
interface Position {
  q: number;
  r: number;
}

export interface Hex extends Position {
  terrain: Resource | 'desert';
  /** The roll that makes it produce. Null for the desert. */
  token: number | null;
}

export interface Port {
  edge: number;
  /** The resource it trades 2:1. Null trades anything 3:1. */
  resource: Resource | null;
}

/** A point where hexes meet, which can hold a settlement or city. */
export interface Corner {
  x: number;
  y: number;
  hexes: number[];
  edges: number[];
}

/** The side of a hex, which can hold a road. */
export interface Edge {
  ends: [number, number];
  hexes: number[];
}

export interface Layout {
  corners: Corner[];
  edges: Edge[];
}

/** The centre of a hex, in the same whole-number grid as the corners. */
export const centreOf = ({ q, r }: Position) => ({ x: 2 * q + r, y: 3 * r });

const CORNER_OFFSETS = [
  [0, -2],
  [1, -1],
  [1, 1],
  [0, 2],
  [-1, 1],
  [-1, -1],
] as const;

/**
 * Works out the corners and edges of any set of hexes. The same hexes in the same order always give
 * the same numbering, so saved matches can refer to corners and edges by number. Don't change the
 * result, as it is shared.
 */
export function layOut(hexes: Position[]): Layout {
  const key = hexes.map(({ q, r }) => `${q},${r}`).join(' ');
  if (latest?.key !== key) latest = { key, layout: workOutLayout(hexes) };
  return latest.layout;
}

/** The rules ask for the same layout many times per move. */
let latest: { key: string; layout: Layout } | undefined;

function workOutLayout(hexes: Position[]): Layout {
  const corners: Corner[] = [];
  const edges: Edge[] = [];
  const cornerAt = new Map<string, number>();
  const edgeAt = new Map<string, number>();

  for (const [hex, position] of hexes.entries()) {
    const centre = centreOf(position);
    const around = CORNER_OFFSETS.map(([dx, dy]) => {
      const x = centre.x + dx;
      const y = centre.y + dy;
      const key = `${x},${y}`;
      const corner = cornerAt.get(key) ?? corners.push({ x, y, hexes: [], edges: [] }) - 1;
      cornerAt.set(key, corner);
      corners[corner]?.hexes.push(hex);
      return corner;
    });
    for (const [i, from] of around.entries()) {
      const to = around[(i + 1) % around.length] as number;
      const ends: [number, number] = from < to ? [from, to] : [to, from];
      const key = ends.join();
      let edge = edgeAt.get(key);
      if (edge === undefined) {
        edge = edges.push({ ends, hexes: [] }) - 1;
        edgeAt.set(key, edge);
        for (const end of ends) corners[end]?.edges.push(edge);
      }
      edges[edge]?.hexes.push(hex);
    }
  }
  return { corners, edges };
}

/** The edges around an island, in order. */
function coastOf({ corners, edges }: Layout) {
  const isCoast = (edge: number) => edges[edge]?.hexes.length === 1;
  const coast: number[] = [];
  let edge: number | undefined = edges.findIndex((_, i) => isCoast(i));
  let corner = edges[edge]?.ends[1] as number;
  while (edge !== undefined) {
    coast.push(edge);
    const next = corners[corner]?.edges.find((e) => isCoast(e) && !coast.includes(e));
    edge = next;
    if (next !== undefined) corner = edges[next]?.ends.find((end) => end !== corner) as number;
  }
  return coast;
}

const RED_TOKENS = [6, 8];

/** Rows of hexes, each centred under the one above. */
function positionsOf(rows: number[]): Position[] {
  const middle = (rows.length - 1) / 2;
  // Neighbouring rows are half a hex apart, so centring can need half a hex more.
  const shift = ((rows[0] as number) - 1 - middle) % 2 === 0 ? 0 : 1;
  return rows.flatMap((length, row) =>
    Array.from({ length }, (_, i) => {
      const r = row - middle;
      return { q: (2 * i - (length - 1) + shift - r) / 2, r };
    }),
  );
}

/** Shuffles a map, with a 6 or 8 never beside another. */
export function createMap(plan: MapPlan, random: Random): { hexes: Hex[]; ports: Port[] } {
  const positions = positionsOf(plan.rows);
  const layout = layOut(positions);
  const terrains = random.shuffle(
    Object.entries(plan.terrains).flatMap(([terrain, count]) =>
      Array<Hex['terrain']>(count).fill(terrain as Hex['terrain']),
    ),
  );

  const isRed = (token: number) => RED_TOKENS.includes(token);
  const producing = random.shuffle(
    terrains.flatMap((terrain, hex) => (terrain === 'desert' ? [] : [hex])),
  );
  const reds = random.shuffle(plan.tokens.filter(isRed));
  const others = random.shuffle(plan.tokens.filter((token) => !isRed(token)));
  const redHexes = pickApart(producing, reds.length, layout) ?? [];
  const tokens = new Map<number, number>();
  for (const hex of redHexes) tokens.set(hex, reds.pop() as number);
  for (const hex of producing) if (!tokens.has(hex)) tokens.set(hex, others.pop() as number);

  const coast = coastOf(layout);
  let place = random.int(coast.length);
  const ports = random.shuffle(plan.ports).map((resource, i) => {
    const port = { edge: coast[place % coast.length] as number, resource };
    place += plan.portGaps[i] as number;
    return port;
  });

  return {
    hexes: positions.map((position, hex) => ({
      ...position,
      terrain: terrains[hex] as Hex['terrain'],
      token: tokens.get(hex) ?? null,
    })),
    ports,
  };
}

/** The first way to choose this many hexes, in the order given, with none side by side. */
function pickApart(hexes: number[], count: number, layout: Layout): number[] | undefined {
  if (count === 0) return [];
  for (const [i, hex] of hexes.entries()) {
    const touches = (other: number) =>
      layout.edges.some((edge) => edge.hexes.includes(hex) && edge.hexes.includes(other));
    const rest = pickApart(
      hexes.slice(i + 1).filter((other) => !touches(other)),
      count - 1,
      layout,
    );
    if (rest) return [hex, ...rest];
  }
}
