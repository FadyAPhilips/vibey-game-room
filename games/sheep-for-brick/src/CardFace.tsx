import type { ReactNode } from 'react';
import { ResourceArt } from './art.tsx';
import type { Card } from './deck.ts';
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
  deny: (
    <>
      <path d="M-20-30h40v60h-40z" fill="#fff6df" />
      <path d="M-10-14h20M-10-2h20M-10 10h20" stroke="#ad8a50" strokeWidth="5" />
      <circle r="27" fill="none" stroke="#d8433f" strokeWidth="8" />
      <path d="M-19-19 19 19" stroke="#d8433f" strokeWidth="8" />
    </>
  ),
  personal: (
    <>
      <path d="M-26-14 0-26 26-14V16L0 30-26 16z" fill="#fff6df" />
      <path d="M0 0 26-14V16L0 30z" fill="#d9c9a4" />
      <path d="M0 0-26-14V16L0 30z" fill="#efe2c4" />
      <path
        d="M0-14h0M-17-1h0M-9 16h0M13 8h0"
        stroke="#2f2a35"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </>
  ),
  thief: (
    <>
      <path d="M-4-26h30v42H-4z" fill="#f0b43c" />
      <path d="M11-17l3 8 8 .500-6 5 2 8-7-4-7 4 2-8-6-5 8-.500z" fill="#fff6df" />
      <path
        d="M-34 32V14q0-9 10-10L6-2q8-1 8 5t-7 7l-10 2 20-1q8 0 8 6t-8 7l-28 8z"
        fill="#2f2a35"
      />
    </>
  ),
  demolish: (
    <>
      <path d="M-5-8H5v40H-5z" fill="#9a6233" />
      <path d="M-26-30h44l12 11-12 11h-44z" fill="#95a0ae" />
      <path d="M-26-30h12v22h-12z" fill="#c4ccd6" />
      <path d="M-28 30l6-10 8 10zM12 30l8-14 10 14z" fill="#d8433f" />
    </>
  ),
  loaded: (
    <>
      <rect x="-32" y="-6" width="34" height="34" rx="7" fill="#fff6df" />
      <rect x="0" y="-30" width="32" height="32" rx="7" fill="#d8433f" />
      <path
        d="M-23 3h0M-7 3h0M-15 11h0M-23 19h0M-7 19h0"
        stroke="#2f2a35"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M8-22h0M24-22h0M8-6h0M24-6h0"
        stroke="#fff6df"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  festival: (
    <>
      <path d="M-34-24Q0-4 34-24" fill="none" stroke="#fff6df" strokeWidth="3" />
      <path d="M-29-21l13 6-8 11zM-7-14H7L0 0zM29-21l-13 6 8 11z" fill="#f0b43c" />
      <path d="M-26 32 0 4l26 28z" fill="#d8433f" />
      <path d="M-9 32 0 4l9 28z" fill="#fff6df" />
    </>
  ),
  tax: (
    <>
      <path
        d="M-14-16-20-31h40l-6 15C28-6 32 8 28 20 25 31 14 32 0 32s-25-1-28-12C-32 8-28-6-14-16z"
        fill="#c9a76a"
      />
      <path d="M-15-16h30" stroke="#7b4e2a" strokeWidth="6" strokeLinecap="round" />
      <circle cy="10" r="13" fill="#f0b43c" />
      <path d="M0 3v14M-7 10H7" stroke="#7b4e2a" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  surveyor: (
    <>
      <path
        d="M0-4-20 32M0-4 20 32M0-4v36"
        stroke="#9a6233"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M-24-26h36v18h-36z" fill="#95a0ae" />
      <path d="M12-30h14v26H12z" fill="#c4ccd6" />
      <circle cx="-24" cy="-17" r="6" fill="#f0b43c" />
    </>
  ),
  fleet: (
    <>
      <path d="M-32 12h64q-4 19-18 19h-28q-14 0-18-19z" fill="#9a6233" />
      <path d="M0-32V12" stroke="#7b4e2a" strokeWidth="5" />
      <path d="M4-29q26 12 22 36H4zM-4-22Q-24-8-24 7h20z" fill="#fff6df" />
    </>
  ),
  spy: (
    <>
      <path d="M-34 0Q0-34 34 0 0 34-34 0z" fill="#fff6df" />
      <circle r="14" fill="#1f8a78" />
      <circle r="6" fill="#2f2a35" />
      <path
        d="M-28-22l-5-7M0-28v-6M28-22l5-7"
        stroke="#fff6df"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  masquerade: (
    <>
      <path
        d="M-33-14Q-16-24 0-13 16-24 33-14 34 16 14 16 4 16 0 6-4 16-14 16-34 16-33-14z"
        fill="#d8433f"
      />
      <path d="M-24-3q8-8 16 0-8 8-16 0zM8-3q8-8 16 0-8 8-16 0z" fill="#2f2a35" />
      <path
        d="M0-14q-2-16 8-20M0-14q-8-10-18-14"
        fill="none"
        stroke="#f0b43c"
        strokeWidth="4"
        strokeLinecap="round"
      />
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
