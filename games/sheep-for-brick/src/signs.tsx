import type { ReactNode } from 'react';
import { colorOf, inkOf } from './art.tsx';
import type { Piece } from './index.ts';
import { City, FIGURES, Settlement } from './pieces.tsx';

const ICONS = {
  crown: 'M1.5 7.800h7M1.500 6.500 1 2.500l2.500 2L5 1.800l1.500 2.700L9 2.500l-.5 4z',
  points:
    'M3 1.5h4v3a2 2 0 0 1-4 0zM3 2.2H1.5c0 1.6.6 2.3 1.7 2.4M7 2.2h1.5c0 1.6-.6 2.3-1.7 2.4M5 6.5v1.5M3.3 8.5h3.4',
  cards: 'M1.5 3h4v5.5h-4zM4 3V1.5h4.5V7H5.5',
  development:
    'M2.2 1.2h5.6v7.6H2.2zM5 3l.6 1.4 1.4.1-1.1 1 .4 1.5L5 6.2l-1.3.8.4-1.5-1.1-1 1.4-.1z',
  knights: 'M8.5 1.5 4 6M2.5 5l2.5 2.5M3.2 6.8 1.5 8.5M8.5 1.5 8 3.5 4.7 6.7',
  tokens: 'M5 1.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6M5 3v4M3 5h4',
  road: 'M3.5 1.5 1.5 8.5M6.5 1.5l2 7M5 2v1.2M5 4.5v1.2M5 7v1.5',
  dice: 'M2.800 1.200h4.400a1.600 1.600 0 0 1 1.600 1.600v4.400a1.600 1.600 0 0 1-1.600 1.600H2.800a1.600 1.600 0 0 1-1.600-1.600V2.800a1.600 1.600 0 0 1 1.600-1.600M3.300 3.300h0M6.700 3.300h0M5 5h0M3.300 6.700h0M6.700 6.700h0',
};
export type Sign = keyof typeof ICONS;

/** A small drawn sign, in the color of the text around it. */
export const SignIcon = ({ name }: { name: Sign }) => (
  <svg className="sfb-sign" viewBox="0 0 10 10" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

/** A name on that player's color, so it's clear at a glance who it is. */
export const NameTag = ({ seat, children }: { seat: number; children: ReactNode }) => (
  <span className="sfb-tag" style={{ background: colorOf(seat), color: inkOf(seat) }}>
    {children}
  </span>
);

export const Figure = ({ name }: { name: keyof typeof FIGURES }) => (
  <svg className="sfb-figure" viewBox="-27 -40 54 80" aria-hidden="true">
    {FIGURES[name]}
  </svg>
);

const BOXES: Record<Piece, string> = {
  road: '-28 -28 56 56',
  settlement: '-28 -30 56 56',
  city: '-42 -66 84 96',
};
export const PieceIcon = ({ piece, seat }: { piece: Piece; seat: number }) => (
  <svg className="sfb-figure" viewBox={BOXES[piece]} aria-hidden="true">
    {piece === 'settlement' && <Settlement seat={seat} />}
    {piece === 'city' && <City seat={seat} />}
    {piece === 'road' && (
      <path
        d="M-25 9 19-16l6 9-44 25z"
        fill={colorOf(seat)}
        stroke="#e9e0cf"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

/** A resource card nobody else may know. */
export const HiddenCard = () => <span className="sfb-hidden-card">?</span>;
