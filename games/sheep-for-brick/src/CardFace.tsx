import type { ReactNode } from 'react';
import { ResourceArt } from './art.tsx';
import type { Card } from './cards.ts';
import { Scene, Sheaf } from './scenery.tsx';
import type { Good } from './trade.ts';

/** The picture on a resource card. The card's name and count are written over it. */
export function ResourceFace({ resource }: { resource: Good }) {
  return resource === 'token' ? (
    <svg viewBox="-2 -2.500 14 15" className="sfb-face sfb-rare" aria-hidden="true">
      <ResourceArt resource="token" />
    </svg>
  ) : (
    <svg
      viewBox="-54 -84 108 116"
      preserveAspectRatio="xMidYMid slice"
      className="sfb-face"
      aria-hidden="true"
    >
      <Scene terrain={resource} />
    </svg>
  );
}

/** Around 0,0 and up to 35 from it. */
const PICTURES: Record<Card, ReactNode> = {
  knight: (
    <>
      <path d="M-22 32V-6a22 24 0 0 1 44 0v38z" fill="#c4ccd6" />
      <path d="M0-30a22 24 0 0 1 22 24v38H0z" fill="#95a0ae" />
      <path d="M-16-4H16v7H4v24h-8V3h-12z" fill="#2f2a35" />
      <path d="M0-29q4-15 23-12-6 12-22 14z" fill="#d8433f" />
    </>
  ),
  point: (
    <>
      <path
        d="M-17-20h-13q0 20 16 22M17-20h13q0 20-16 22"
        fill="none"
        stroke="#cf8f1f"
        strokeWidth="5"
      />
      <path d="M-19-28h38q0 38-14 41v9h10v9h-30v-9h10v-9q-14-3-14-41z" fill="#f0b43c" />
      <path d="M0-28h19q0 38-14 41v9h10v9H0z" fill="#cf8f1f" />
    </>
  ),
  roads: (
    <>
      <path d="M-30 33-9-30H9l21 63z" fill="#c9a76a" />
      <path d="M0-30h9l21 63H0z" fill="#ad8a50" />
      <path d="M0-24v9M0-6v12M0 16v14" stroke="#fff6df" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  plenty: (
    <>
      <g transform="translate(-13 6) scale(.95)">
        <Sheaf />
      </g>
      <g transform="translate(13 6) scale(.95)">
        <Sheaf />
      </g>
      <path d="M-32 2h64l-8 29h-48z" fill="#9a6233" />
      <path d="M-32 2h64l-2 8h-60zM-27 20h54l-1.500 5h-51z" fill="#c58a50" />
    </>
  ),
  monopoly: (
    <>
      <path d="M-32 26-37-18-17-2 0-32 17-2 37-18 32 26z" fill="#f0b43c" />
      <path d="M0-32 17-2 37-18 32 26H0z" fill="#cf8f1f" />
      <circle cy="11" r="7" fill="#d8433f" />
    </>
  ),
};

export function DevelopmentFace({ card }: { card: Card }) {
  return (
    <svg viewBox="-50 -48 100 96" className="sfb-face sfb-rare" aria-hidden="true">
      {PICTURES[card]}
    </svg>
  );
}
