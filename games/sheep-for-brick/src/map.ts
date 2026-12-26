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
  /** The corners one step away, even if there is only water in between. */
  near: number[];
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

/** Whether there is land in the top left of the map, where the board shows whose turn it is. */
export function fillsTopLeft(hexes: Position[]) {
  const centres = hexes.map(centreOf);
  const xs = centres.map(({ x }) => x);
  const ys = centres.map(({ y }) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  return centres.some(({ x, y }) => x - left < width * 0.15 && y - top < height * 0.15);
}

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
      const corner =
        cornerAt.get(key) ?? corners.push({ x, y, hexes: [], edges: [], near: [] }) - 1;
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
  for (const corner of corners) {
    corner.near = corners.flatMap(({ x, y }, i) => {
      const [dx, dy] = [Math.abs(x - corner.x), Math.abs(y - corner.y)];
      return (dx === 1 && dy === 1) || (dx === 0 && dy === 2) ? [i] : [];
    });
  }
  return { corners, edges };
}

const NEIGHBOURS = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const;
const keyOf = ({ q, r }: Position) => `${q},${r}`;

/** Every water position beside land that connects to the open sea, so without the lakes. */
function seaAround(hexes: Position[]): Set<string> {
  const land = new Set(hexes.map(keyOf));
  const xs = hexes.map((hex) => centreOf(hex).x);
  const rows = hexes.map(({ r }) => r);
  const isNear = (hex: Position) => {
    const { x } = centreOf(hex);
    return (
      x >= Math.min(...xs) - 2 &&
      x <= Math.max(...xs) + 2 &&
      hex.r >= Math.min(...rows) - 1 &&
      hex.r <= Math.max(...rows) + 1
    );
  };
  // Starts above the land and spreads out from there.
  const top = hexes.find(({ r }) => r === Math.min(...rows)) as Position;
  const todo: Position[] = [{ q: top.q, r: top.r - 1 }];
  const sea = new Set(todo.map(keyOf));
  for (let hex = todo.pop(); hex; hex = todo.pop()) {
    for (const [q, r] of NEIGHBOURS) {
      const next = { q: hex.q + q, r: hex.r + r };
      const key = keyOf(next);
      if (sea.has(key) || land.has(key) || !isNear(next)) continue;
      sea.add(key);
      todo.push(next);
    }
  }
  return sea;
}

/** The edges along the open sea, in order around one island after another. */
function coastOf(hexes: Position[], { corners, edges }: Layout) {
  const sea = seaAround(hexes);
  /** The water a coastal edge faces. */
  const waterAt = (edge: number) => {
    const [hex, ...others] = edges[edge]?.hexes ?? [];
    if (hex === undefined || others.length > 0) return;
    const { q, r } = hexes[hex] as Position;
    const land = centreOf({ q, r });
    const [a, b] = (edges[edge]?.ends ?? []).map((end) => corners[end]) as [Corner, Corner];
    // The edge is halfway between both centres, and its middle is halfway between its ends.
    const x = a.x + b.x - land.x;
    const row = (a.y + b.y - land.y) / 3;
    const key = keyOf({ q: (x - row) / 2, r: row });
    return sea.has(key) ? key : undefined;
  };

  const coast: { edge: number; water: string }[] = [];
  const seen = new Set<number>();
  for (const first of edges.keys()) {
    let edge: number | undefined = first;
    let corner = edges[first]?.ends[1] as number;
    while (edge !== undefined && !seen.has(edge)) {
      const water = waterAt(edge);
      if (!water) break;
      seen.add(edge);
      coast.push({ edge, water });
      edge = corners[corner]?.edges.find((other) => !seen.has(other) && waterAt(other));
      const ends = edges[edge ?? -1]?.ends;
      if (ends) corner = ends[0] === corner ? ends[1] : ends[0];
    }
  }
  return coast;
}

/** Spreads ports evenly, each with its own corners and its own piece of water. */
function placePorts(
  resources: (Resource | null)[],
  hexes: Position[],
  layout: Layout,
  random: Random,
): Port[] {
  const coast = coastOf(hexes, layout);
  const endsOf = (edge: number): number[] => layout.edges[edge]?.ends ?? [];
  const start = random.int(coast.length);
  const taken: typeof coast = [];
  return resources.flatMap((resource, i) => {
    const from = start + Math.floor((i * coast.length) / resources.length);
    for (let step = 0; step < coast.length; step++) {
      const place = coast[(from + step) % coast.length] as (typeof coast)[number];
      const isFree = taken.every(
        ({ edge, water }) =>
          water !== place.water && endsOf(edge).every((end) => !endsOf(place.edge).includes(end)),
      );
      if (!isFree) continue;
      taken.push(place);
      return [{ edge: place.edge, resource }];
    }
    // A very small map can run out of coast.
    return [];
  });
}

const RED_TOKENS = [6, 8];

function positionsOf(shape: string[]): Position[] {
  // Which of the two ways the rows are offset does not matter, as long as positions are whole.
  const shift = (shape[0]?.search(/[#.]/) ?? 0) % 2;
  return shape.flatMap((row, r) =>
    [...row].flatMap((mark, x) => (mark === '#' ? [{ q: (x - shift - r) / 2, r }] : [])),
  );
}

/** Shuffles a map, with a 6 or 8 never beside another. */
export function createMap(plan: MapPlan, random: Random): { hexes: Hex[]; ports: Port[] } {
  const positions = positionsOf(plan.shape);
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

  const ports = placePorts(random.shuffle(plan.ports), positions, layout, random);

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
