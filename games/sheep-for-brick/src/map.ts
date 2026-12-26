import type { Random } from '@vibey/engine';
import type { MapPlan } from './maps.ts';

export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];

/** Where a hex sits: q counts to the right along a row, and r counts rows downwards. */
interface Position {
  q: number;
  r: number;
}

/** A hex of a map before it is shuffled. */
export interface LandHex extends Position {
  /** Any means it gets one of the map's shuffled terrains. */
  terrain: 'any' | Hex['terrain'];
  /** Left out when it gets one of the map's shuffled numbers. */
  token?: number;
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

/** A port that is in the same place in every game. */
export interface FixedPort extends Position {
  /** Which side of the hex it is on, as a position in SIDES. */
  side: number;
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

/** The steps to the hexes around one. Saved maps use the order, so don't change it. */
export const SIDES = [
  { name: 'right', q: 1, r: 0 },
  { name: 'lower right', q: 0, r: 1 },
  { name: 'lower left', q: -1, r: 1 },
  { name: 'left', q: -1, r: 0 },
  { name: 'upper left', q: 0, r: -1 },
  { name: 'upper right', q: 1, r: -1 },
];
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
    for (const { q, r } of SIDES) {
      const next = { q: hex.q + q, r: hex.r + r };
      const key = keyOf(next);
      if (sea.has(key) || land.has(key) || !isNear(next)) continue;
      sea.add(key);
      todo.push(next);
    }
  }
  return sea;
}

/** An edge along the open sea: a side of a land hex, and the water it faces. */
export interface CoastPlace extends Position {
  side: number;
  edge: number;
  water: string;
}

/** The edges along the open sea, in order around one island after another. */
export function coastOf(hexes: Position[], { corners, edges }: Layout): CoastPlace[] {
  if (hexes.length === 0) return [];
  const sea = seaAround(hexes);
  const placeAt = (edge: number): CoastPlace | undefined => {
    const [hex, ...others] = edges[edge]?.hexes ?? [];
    if (hex === undefined || others.length > 0) return;
    const { q, r } = hexes[hex] as Position;
    const land = centreOf({ q, r });
    const [a, b] = (edges[edge]?.ends ?? []).map((end) => corners[end]) as [Corner, Corner];
    // The edge is halfway between both centres, and its middle is halfway between its ends.
    const x = a.x + b.x - land.x;
    const row = (a.y + b.y - land.y) / 3;
    const facing = { q: (x - row) / 2, r: row };
    const water = keyOf(facing);
    if (!sea.has(water)) return;
    const side = SIDES.findIndex((step) => q + step.q === facing.q && r + step.r === facing.r);
    return { q, r, side, edge, water };
  };

  const coast: CoastPlace[] = [];
  const seen = new Set<number>();
  for (const first of edges.keys()) {
    let edge: number | undefined = first;
    let corner = edges[first]?.ends[1] as number;
    while (edge !== undefined && !seen.has(edge)) {
      const place = placeAt(edge);
      if (!place) break;
      seen.add(edge);
      coast.push(place);
      edge = corners[corner]?.edges.find((other) => !seen.has(other) && placeAt(other));
      const ends = edges[edge ?? -1]?.ends;
      if (ends) corner = ends[0] === corner ? ends[1] : ends[0];
    }
  }
  return coast;
}

/** Every port needs its own corners and its own piece of water. */
export function hasRoomForPort(place: CoastPlace, taken: CoastPlace[], { edges }: Layout) {
  const ends: number[] = edges[place.edge]?.ends ?? [];
  return taken.every(
    ({ edge, water }) =>
      water !== place.water && !edges[edge]?.ends.some((end) => ends.includes(end)),
  );
}

export const isSamePlace = (a: Position & { side: number }, b: Position & { side: number }) =>
  a.q === b.q && a.r === b.r && a.side === b.side;

/** Leaves out the ports that can't be there, such as after their stretch of coast is gone. */
export function portsThatFit(ports: FixedPort[], hexes: Position[]): (FixedPort & CoastPlace)[] {
  if (ports.length === 0) return [];
  const layout = layOut(hexes);
  const coast = coastOf(hexes, layout);
  const fitting: (FixedPort & CoastPlace)[] = [];
  for (const port of ports) {
    const place = coast.find((other) => isSamePlace(other, port));
    if (place && hasRoomForPort(place, fitting, layout)) fitting.push({ ...port, ...place });
  }
  return fitting;
}

/** Spreads ports evenly over the coast that the fixed ones leave free. */
function placePorts(
  resources: (Resource | null)[],
  fixed: FixedPort[],
  hexes: Position[],
  layout: Layout,
  random: Random,
): Port[] {
  const placed = portsThatFit(fixed, hexes);
  const ports = placed.map(({ edge, resource }): Port => ({ edge, resource }));
  const coast = coastOf(hexes, layout).filter((place) => hasRoomForPort(place, placed, layout));
  if (coast.length === 0) return ports;
  const start = random.int(coast.length);
  const taken: CoastPlace[] = [];
  const others = resources.flatMap((resource, i): Port[] => {
    const from = start + Math.floor((i * coast.length) / resources.length);
    for (let step = 0; step < coast.length; step++) {
      const place = coast[(from + step) % coast.length] as CoastPlace;
      if (!hasRoomForPort(place, taken, layout)) continue;
      taken.push(place);
      return [{ edge: place.edge, resource }];
    }
    // A very small map can run out of coast.
    return [];
  });
  return [...ports, ...others];
}

const RED_TOKENS = [6, 8];

/**
 * Shuffles everything that isn't fixed. No 6 or 8 ends up beside another if it can be helped, apart
 * from fixed ones.
 */
export function createMap(plan: MapPlan, random: Random): { hexes: Hex[]; ports: Port[] } {
  const layout = layOut(plan.land);
  const pool = random.shuffle(
    Object.entries(plan.terrains).flatMap(([terrain, count]) =>
      Array<Hex['terrain']>(count).fill(terrain as Hex['terrain']),
    ),
  );
  const terrains = plan.land.map(({ terrain }) =>
    terrain === 'any' ? (pool.pop() as Hex['terrain']) : terrain,
  );

  const fixed = new Map(
    plan.land.flatMap(({ token }, hex) => (token === undefined ? [] : [[hex, token] as const])),
  );
  const tokens = placeTokens(terrains, plan.tokens, fixed, layout, random);

  const ports = placePorts(
    random.shuffle(plan.ports),
    plan.fixedPorts ?? [],
    plan.land,
    layout,
    random,
  );

  return {
    hexes: plan.land.map(({ q, r }, hex) => ({
      q,
      r,
      terrain: terrains[hex] as Hex['terrain'],
      token: tokens.get(hex) ?? null,
    })),
    ports,
  };
}

/** The same map with its numbers in other places. */
export function shuffleTokens(hexes: Hex[], random: Random): Hex[] {
  const terrains = hexes.map(({ terrain }) => terrain);
  const all = hexes.flatMap(({ token }) => token ?? []);
  const tokens = placeTokens(terrains, all, new Map(), layOut(hexes), random);
  return hexes.map((hex, i) => ({ ...hex, token: tokens.get(i) ?? null }));
}

/** Gives every hex that produces something a number, by hex. */
function placeTokens(
  terrains: Hex['terrain'][],
  toPlace: number[],
  fixed: Map<number, number>,
  layout: Layout,
  random: Random,
): Map<number, number> {
  const tokens = new Map(fixed);
  const isRed = (token: number) => RED_TOKENS.includes(token);
  const fixedReds = [...tokens].flatMap(([hex, token]) => (isRed(token) ? [hex] : []));
  const producing = random.shuffle(
    terrains.flatMap((terrain, hex) => (terrain === 'desert' || tokens.has(hex) ? [] : [hex])),
  );
  const reds = random.shuffle(toPlace.filter(isRed));
  const others = random.shuffle(toPlace.filter((token) => !isRed(token)));
  const redHexes = pickApart(producing, reds.length, fixedReds, layout, random);
  for (const hex of redHexes) tokens.set(hex, reds.pop() as number);
  for (const hex of producing) if (!tokens.has(hex)) tokens.set(hex, others.pop() as number);
  return tokens;
}

/**
 * Chooses this many hexes with none side by side, or beside the ones to avoid. If that seems
 * impossible, some will be.
 */
function pickApart(
  hexes: number[],
  count: number,
  avoid: number[],
  layout: Layout,
  random: Random,
): number[] {
  const beside = new Map([...hexes, ...avoid].map((hex) => [hex, new Set<number>()]));
  for (const { hexes: both } of layout.edges) {
    const [a, b] = both as [number, number?];
    if (b === undefined) continue;
    beside.get(a)?.add(b);
    beside.get(b)?.add(a);
  }
  const free = hexes.filter((hex) => !avoid.some((other) => beside.get(hex)?.has(other)));
  let best: number[] = [];
  for (let attempt = 0; attempt < 100 && best.length < count; attempt++) {
    const picked: number[] = [];
    for (const hex of random.shuffle(free)) {
      if (!picked.some((other) => beside.get(hex)?.has(other))) picked.push(hex);
    }
    if (picked.length > best.length) best = picked;
  }
  const others = hexes.filter((hex) => !best.includes(hex));
  return [...best, ...others].slice(0, count);
}
