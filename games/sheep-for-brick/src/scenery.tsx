import { memo, type ReactNode } from 'react';
import type { SeenHex } from './fog.ts';

type Terrain = SeenHex['terrain'];

/** Where a drawing goes: across, down and its size, and -1 to face the other way. */
type Spot = [x: number, y: number, scale: number, facing?: -1];

const at = ([x, y, scale, facing]: Spot) =>
  `translate(${x} ${y}) scale(${scale * (facing ?? 1)} ${scale})`;
const put = (Drawing: () => ReactNode, spots: Spot[]) =>
  spots.map((spot) => (
    <g key={spot.join()} transform={at(spot)}>
      <Drawing />
    </g>
  ));

// The things in the scenes. Each stands on 0,0 and is up to 50 high.
export const Tree = () => (
  <>
    <ellipse cy="2" rx="13" ry="4" opacity=".2" />
    <path d="M-3-6h6v8h-6z" fill="#6b4527" />
    <path d="M0-46 9-30H5L13-17H8L17-4Q0 3-17-4L-8-17h-5L-5-30h-4z" fill="#2f6b46" />
    <path d="M0-46 9-30H5L13-17H8L17-4Q9 0 0 0z" fill="#24563a" />
  </>
);
export const Sheep = () => (
  <g transform="translate(0 -14)">
    <ellipse cy="13" rx="20" ry="4" opacity=".15" />
    <path
      d="M-9 4v9M-3 5v9M6 5v9M11 4v9"
      stroke="#41362f"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M-14 6a8 8 0 0 1-3-13 9 9 0 0 1 11-9 10 10 0 0 1 15 0 9 9 0 0 1 9 11 8 8 0 0 1-4 11q-14 5-28 0z"
      fill="#fffaf0"
      stroke="#a89a88"
      strokeWidth="1.6"
    />
    <path d="M-14 6q14 5 28 0a8 8 0 0 0 5-7q-16 8-36 2 0 4 3 5z" fill="#ddd3c4" />
    <path d="M15-13q9-2 11 6 0 8-6 8-6-1-7-7z" fill="#41362f" />
    <circle cx="21" cy="-6" r="1.4" fill="#fff" />
  </g>
);
export const Sheaf = () => (
  <>
    <ellipse cy="1" rx="11" ry="3" opacity=".15" />
    <path d="M-9 0Q-3-11-12-27L-5-34 0-38 6-34 12-27Q3-11 9 0z" fill="#e0a02c" />
    <path d="M2 0Q3-15 3-36L12-27Q3-11 9 0z" fill="#bd7c18" />
    <path
      d="M-12-27l-3-7M-5-33l-1-8M0-37v-9M6-33l1-8M12-27l3-7"
      stroke="#f8d878"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <path d="M-6-13H6" stroke="#9a4f1d" strokeWidth="4" />
  </>
);
export const Mountain = () => (
  <>
    <path d="M-30 0-10-31 0-50 13-25 30 0z" fill="#8f9bab" />
    <path d="M0-50 13-25 30 0H3l-5-22z" fill="#667284" />
    <path d="M0-50-7-36l4 3 3-5 4 6 3-4z" fill="#fff" />
  </>
);
const BRICKS: [number, number][] = [
  [-22, -10],
  [-7, -10],
  [8, -10],
  [-15, -20],
  [0, -20],
  [-7, -30],
];
export const Bricks = () => (
  <>
    <ellipse cy="1" rx="25" ry="4" opacity=".2" />
    {BRICKS.map(([x, y]) => (
      <g key={`${x},${y}`}>
        <path d={`M${x} ${y}h14v9h-14z`} fill="#b9492c" />
        <path d={`M${x} ${y}h14v3h-14z`} fill="#e58a66" />
      </g>
    ))}
  </>
);

const FIELDS = Array.from({ length: 13 }, (_, i) => -84 + i * 15);

/** What a hex shows, behind its number. The sides of the hex are 100 long. */
const SCENES: Record<Terrain, () => ReactNode> = {
  wood: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#5d9a57" />
      <path d="M-90-50Q-40-90 10-60T90-55V100H-90z" fill="#4f8b50" />
      <path d="M-90 30Q-20 0 90 40V100H-90z" fill="#69a65d" />
      {put(Tree, [
        [-18, -48, 0.85],
        [21, -53, 0.9],
        [1, -30, 0.95],
        [-53, -22, 1],
        [49, -24, 0.9],
        [-28, -14, 0.85],
        [27, -13, 1],
        [-64, 12, 0.9],
        [66, 11, 0.95],
      ])}
      <g className="sfb-detail">
        {put(Tree, [
          [-52, 42, 0.95],
          [54, 44, 0.85],
          [-28, 74, 0.9],
          [30, 75, 0.95],
          [1, 91, 0.85],
        ])}
      </g>
    </>
  ),
  brick: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#e09a6c" />
      <path d="M-90-20Q-60-70-25-52T30-66 90-30V100H-90z" fill="#cd7a4f" />
      <path d="M-90 5Q-45-35 0-14T90-8V100H-90z" fill="#bf6841" />
      <path d="M-90 40Q-20 5 90 38V100H-90z" fill="#d58558" />
      <path d="M-90 72Q0 45 90 74V100H-90z" fill="#c9744a" />
      <path
        className="sfb-detail"
        d="M-80-8Q-45-34-8-18M20-44Q48-60 78-32M-80 58Q-40 38-20 36M40 44Q62 48 84 58"
        stroke="#a5532f"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      {put(Bricks, [
        [-22, -24, 1.1],
        [40, -20, 0.8],
      ])}
      <g className="sfb-detail">{put(Bricks, [[-56, 46, 0.6]])}</g>
    </>
  ),
  sheep: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#a8d272" />
      <path d="M-90-35Q-30-80 30-40T90-40V100H-90z" fill="#97c763" />
      <path d="M-90 20Q0-20 90 30V100H-90z" fill="#aed97a" />
      <path d="M-90 70Q0 40 90 75V100H-90z" fill="#9ccb66" />
      {put(Sheep, [
        [-34, -24, 1.05],
        [34, -36, 0.9, -1],
      ])}
      <g className="sfb-detail">
        <path
          d="M-66-30h0M-8-60h0M8-22h0M62-14h0M-70 8h0M-24 66h0M38 62h0M66 50h0"
          stroke="#fff6c8"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {put(Sheep, [
          [-56, 48, 0.8],
          [55, 44, 0.85, -1],
          [4, 86, 0.72],
        ])}
      </g>
    </>
  ),
  wheat: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#efc655" />
      {FIELDS.map((y, i) => (
        <path
          key={y}
          d={`M-95 ${y}Q0 ${y - 28} 95 ${y}`}
          stroke={i % 2 ? '#dcab3b' : '#f8dc7e'}
          strokeWidth="6"
          fill="none"
        />
      ))}
      {put(Sheaf, [
        [-32, -28, 1],
        [4, -38, 1.05],
        [40, -25, 1],
      ])}
      <g className="sfb-detail">
        {put(Sheaf, [
          [-61, 36, 0.85],
          [62, 37, 0.85],
          [-18, 88, 0.6],
          [17, 89, 0.6],
        ])}
      </g>
    </>
  ),
  ore: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#c1ccd5" />
      <path d="M-90-30H90V100H-90z" fill="#a2b09c" />
      <path d="M-90 25Q0 0 90 30V100H-90z" fill="#8fa089" />
      {put(Mountain, [
        [-48, 2, 1.35],
        [47, 0, 1.4],
        [0, 3, 1.7],
      ])}
      <g className="sfb-detail">
        {put(Tree, [
          [-66, 38, 0.5],
          [-54, 46, 0.55],
          [64, 40, 0.55],
        ])}
        <path d="M-32 78l8-12 14 2 4 10zM20 82l6-9 11 3 1 7z" fill="#6f7b8a" />
        <path d="M-32 78l8-12 6 12zM20 82l6-9 4 9z" fill="#93a0b0" />
      </g>
    </>
  ),
  desert: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#f0d9a0" />
      <circle cx="28" cy="-52" r="15" fill="#fff0bd" />
      <path d="M-90-10Q-40-50 10-15T90-20V100H-90z" fill="#e6c684" />
      <path d="M-90 30Q-10-20 90 35V100H-90z" fill="#dcb76f" />
      <path d="M-90 65Q0 30 90 72V100H-90z" fill="#e8c98a" />
      <path
        d="M-42 16V-26M-42-2h-12v-12M-42 4h11v-14"
        stroke="#5f8f55"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  unknown: () => (
    <>
      <path d="M-90-100H90V100H-90z" fill="#8c9ba8" />
      <path d="M-90-52q22-26 45-6 18-26 44-6 22-20 45 2 24-14 46 8V100H-90z" fill="#7b8b99" />
      <path d="M-90 18q24-26 48-4 20-24 44-4 24-22 46 0 22-12 42 4V100H-90z" fill="#6d7d8b" />
    </>
  ),
};

/**
 * The picture for a terrain, in a hex with sides of 100. It fills a bit more than the hex, so
 * whatever shows it cuts it to shape. There are many shapes in it, so it is drawn only once.
 */
export const Scene = memo(function Scene({ terrain }: { terrain: Terrain }) {
  return SCENES[terrain]();
});

/** A scene as a picture of its own, in the shape of the box around a hex. */
export function HexPicture({ terrain }: { terrain: Terrain }) {
  return (
    <svg viewBox="-87 -100 174 200" className="sfb-scene" aria-hidden="true">
      <Scene terrain={terrain} />
    </svg>
  );
}
