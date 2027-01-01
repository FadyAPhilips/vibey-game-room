import { LOOKS } from '@vibey/dibs/art';
import { Scene } from '@vibey/sheep-for-brick/scenery';
import { SHAPES } from '@vibey/trix/faces';
import type { ComponentType, ReactNode } from 'react';

const Cover = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 320 170" aria-hidden="true">
    {children}
  </svg>
);

const HEXES = [
  { terrain: 'ore', x: 0, y: 0 },
  { terrain: 'wheat', x: 1, y: 0 },
  { terrain: 'wood', x: 2, y: 0 },
  { terrain: 'wood', x: -0.5, y: 1 },
  { terrain: 'sheep', x: 0.5, y: 1 },
  { terrain: 'brick', x: 1.5, y: 1 },
  { terrain: 'wheat', x: 2.5, y: 1 },
] as const;

const SheepForBrick = () => (
  <Cover>
    <clipPath id="cover-hex">
      <path d="M0-97 84-48.5V48.5L0 97-84 48.5V-48.5z" />
    </clipPath>
    <path d="M0 0H320V170H0z" fill="#3f9fc0" />
    <g transform="translate(73 42) scale(.5)">
      {HEXES.map(({ terrain, x, y }) => (
        <g key={`${x},${y}`} transform={`translate(${x * 174} ${y * 150})`}>
          <path d="M0-108 94-54V54L0 108-94 54V-54z" fill="#f3dfae" />
          <g clipPath="url(#cover-hex)">
            <Scene terrain={terrain} />
          </g>
        </g>
      ))}
    </g>
  </Cover>
);

/** A card around its own centre, 70 by 100. */
const Card = ({
  x,
  y,
  turn,
  fill = '#fffdf6',
  children,
}: {
  x: number;
  y: number;
  turn: number;
  fill?: string;
  children: ReactNode;
}) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <rect x="-33" y="-48" width="70" height="100" rx="9" opacity=".25" />
    <rect x="-35" y="-50" width="70" height="100" rx="9" fill="#fffdf6" />
    <rect x="-30" y="-45" width="60" height="90" rx="6" fill={fill} />
    {children}
  </g>
);

const sign = (text: string, fill: string) => (
  <>
    <ellipse rx="33" ry="22" fill="#fffdf6" transform="rotate(-55)" />
    <text
      y="15"
      textAnchor="middle"
      fontSize="42"
      fontWeight="800"
      fontFamily="system-ui, sans-serif"
      fill={fill}
    >
      {text}
    </text>
  </>
);

const Moja = () => (
  <Cover>
    <path d="M0 0H320V170H0z" fill="#4b2a6b" />
    <circle cx="160" cy="95" r="95" fill="#613a86" />
    <Card x={78} y={100} turn={-20} fill="#c8232c">
      {sign('7', '#c8232c')}
    </Card>
    <Card x={133} y={86} turn={-7} fill="#f2c230">
      {sign('4', '#a8590a')}
    </Card>
    <Card x={188} y={86} turn={7} fill="#1d7f3a">
      {sign('1', '#1d7f3a')}
    </Card>
    <Card x={243} y={100} turn={20} fill="#1f5fc4">
      {sign('+2', '#1f5fc4')}
    </Card>
  </Cover>
);

const SUITS = [
  { suit: 'spades', rank: 'K', x: 78, y: 100, turn: -20 },
  { suit: 'hearts', rank: 'K', x: 133, y: 86, turn: -7 },
  { suit: 'clubs', rank: 'J', x: 188, y: 86, turn: 7 },
  { suit: 'diamonds', rank: 'Q', x: 243, y: 100, turn: 20 },
] as const;

const Trix = () => (
  <Cover>
    <path d="M0 0H320V170H0z" fill="#7a2430" />
    <circle cx="160" cy="95" r="95" fill="#933140" />
    {SUITS.map(({ suit, rank, ...place }) => (
      <Card key={suit} {...place}>
        <g fill={suit === 'hearts' || suit === 'diamonds' ? '#c62828' : '#26221c'}>
          <text
            x="-19"
            y="-22"
            textAnchor="middle"
            fontSize="22"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            {rank}
          </text>
          <g transform="translate(-23 -16) scale(1.9)">{SHAPES[suit]}</g>
        </g>
      </Card>
    ))}
  </Cover>
);

const PLACES = [
  { district: 'sky', x: 78, y: 100, turn: -20 },
  { district: 'orange', x: 133, y: 86, turn: -7 },
  { district: 'green', x: 188, y: 86, turn: 7 },
  { district: 'blue', x: 243, y: 100, turn: 20 },
] as const;

const Dibs = () => (
  <Cover>
    <path d="M0 0H320V170H0z" fill="#8a2f5d" />
    <circle cx="160" cy="95" r="95" fill="#a33d70" />
    {PLACES.map(({ district, ...place }) => (
      <Card key={district} {...place} fill={LOOKS[district].color}>
        <rect x="-30" y="-26" width="60" height="71" fill="#fffdf6" opacity=".88" />
        <g transform="translate(-22 -13) scale(1.85)" fill={LOOKS[district].color}>
          {LOOKS[district].symbol}
        </g>
      </Card>
    ))}
  </Cover>
);

const TicTacToe = () => (
  <Cover>
    <path d="M0 0H320V170H0z" fill="#21503f" />
    <g fill="none" strokeWidth="9" strokeLinecap="round">
      <path d="M137 20V150M183 20V150M95 62H225M95 108H225" stroke="#fbf6e9" strokeWidth="6" />
      <path
        d="M104 29l20 22M124 29l-20 22M150 74l20 22M170 74l-20 22M196 119l20 22M216 119l-20 22"
        stroke="#f0b43c"
      />
      <circle cx="206" cy="40" r="12" stroke="#7cc4dd" />
      <circle cx="114" cy="85" r="12" stroke="#7cc4dd" />
    </g>
  </Cover>
);

/** The picture for each game on the home page, by game id. */
export const covers: Record<string, ComponentType> = {
  dibs: Dibs,
  moja: Moja,
  'sheep-for-brick': SheepForBrick,
  'tic-tac-toe': TicTacToe,
  trix: Trix,
};
