import type { Hex } from './map.ts';
import type { Good } from './trade.ts';

/** Drawn for this game. Each fits in a 10 by 10 box. */
export function ResourceArt({ resource }: { resource: Good }) {
  switch (resource) {
    case 'wood':
      return (
        <>
          <path d="M4.3 7h1.4v2.5H4.3z" fill="#6b4423" />
          <path d="M5 .5 8 4H6.6L9 7.3H1L3.4 4H2z" fill="#1f5c33" />
        </>
      );
    case 'brick':
      return (
        <g fill="#a63d22" stroke="#fbe3d6" strokeWidth=".5">
          <path d="M1 5.2h4v3H1zM5 5.2h4v3H5zM3 2.2h4v3H3z" />
        </g>
      );
    case 'sheep':
      return (
        <>
          <path d="M3.2 7v2M6.3 7v2" stroke="#3a3a3a" strokeWidth=".8" />
          <path
            d="M2 7.4a1.7 1.7 0 0 1-.5-3.1A1.8 1.8 0 0 1 4 2.6a2 2 0 0 1 3.3.4 1.9 1.9 0 0 1 .6 3.4 1.6 1.6 0 0 1-1.6 1z"
            fill="#fff"
            stroke="#8b8b8b"
            strokeWidth=".3"
          />
          <ellipse cx="8.2" cy="4.4" rx="1.1" ry="1.4" fill="#3a3a3a" />
        </>
      );
    case 'wheat':
      return (
        <>
          <path d="M5 9.5V3" stroke="#8a5a00" strokeWidth=".6" />
          <g fill="#c98a00">
            <ellipse cx="5" cy="1.8" rx=".9" ry="1.5" />
            <path d="M4.8 5C3 5 2.300 4 2.300 2.800 4 2.900 4.800 3.700 4.800 5zM5.200 5C7 5 7.700 4 7.700 2.800 6 2.900 5.200 3.700 5.200 5z" />
            <path d="M4.800 7.700C3 7.700 2.300 6.700 2.300 5.500 4 5.600 4.800 6.400 4.800 7.700zM5.200 7.700C7 7.700 7.700 6.700 7.700 5.500 6 5.600 5.200 6.400 5.200 7.700z" />
          </g>
        </>
      );
    case 'ore':
      return (
        <>
          <path d="M.8 8.500 2.500 4l3-2.500L8.200 4l1 4.500z" fill="#5a6472" />
          <path d="M2.500 4l3-2.500L5 5.500zM8.200 4 5 5.500l1.500 3h2.700z" fill="#8995a5" />
        </>
      );
    case 'token':
      return (
        <>
          <circle cx="5" cy="5" r="4.2" fill="#7a5bb5" stroke="#4b3480" strokeWidth=".6" />
          <path d="M5 2.8v4.4M2.8 5h4.4" stroke="#fff" strokeWidth="1.1" />
        </>
      );
  }
}

export const TERRAIN_COLORS: Record<Hex['terrain'], string> = {
  wood: '#4f9a5b',
  brick: '#d9875f',
  sheep: '#a9d66b',
  wheat: '#f3d25c',
  ore: '#a9b4c2',
  desert: '#e6d5a8',
};

export const PLAYER_COLORS = [
  { name: 'red', fill: '#d62839' },
  { name: 'blue', fill: '#1d5fd1' },
  { name: 'white', fill: '#ffffff' },
  { name: 'purple', fill: '#7a2fb5' },
  { name: 'orange', fill: '#ff8c1a' },
  { name: 'pink', fill: '#ff6ec7' },
  { name: 'black', fill: '#3a3a3a' },
  { name: 'turquoise', fill: '#2ee6d6' },
];
export const colorOf = (seat: number) => PLAYER_COLORS[seat]?.fill ?? '#000';

export function Icon({ resource }: { resource: Good }) {
  return (
    <svg className="sfb-icon" viewBox="0 0 10 10" aria-hidden="true">
      <ResourceArt resource={resource} />
    </svg>
  );
}
