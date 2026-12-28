import { Bricks, Mountain, Sheaf, Sheep, Tree } from './scenery.tsx';
import type { Good } from './trade.ts';

/** The same drawings as on the map. Each fits in a 10 by 10 box. */
const ART = {
  wood: { Drawing: Tree, place: 'translate(5 9.3) scale(.195)' },
  brick: { Drawing: Bricks, place: 'translate(5 8.3) scale(.2)' },
  sheep: { Drawing: Sheep, place: 'translate(4.7 8.8) scale(.21)' },
  wheat: { Drawing: Sheaf, place: 'translate(5 9.3) scale(.195)' },
  ore: { Drawing: Mountain, place: 'translate(5 9) scale(.165)' },
};
export function ResourceArt({ resource }: { resource: Good }) {
  if (resource === 'token') {
    return (
      <>
        <circle cx="5" cy="5" r="4.2" fill="#7a5bb5" stroke="#4b3480" strokeWidth=".6" />
        <path d="M5 2.8v4.4M2.8 5h4.4" stroke="#fff" strokeWidth="1.1" />
      </>
    );
  }
  const { Drawing, place } = ART[resource];
  return (
    <g transform={place}>
      <Drawing />
    </g>
  );
}

const PLAYER_COLORS = [
  '#d8202f', // red
  '#ffdc1f', // yellow
  '#0fa050', // green
  '#1d5fd1', // blue
  '#17161a', // black
  '#ffffff', // white
  '#ff7f11', // orange
  '#b92bc4', // purple, on the pink side so it isn't taken for blue
];
const BLACK = 4;
export const colorOf = (seat: number) => PLAYER_COLORS[seat] ?? '#000';
/** For text on a player's color. */
export const inkOf = (seat: number) => ([1, 2, 5, 6].includes(seat) ? '#26221c' : '#ffffff');
/** What a player's pieces are outlined with. Black pieces need a light line to show their shape. */
export const outlineOf = (seat: number) => (seat === BLACK ? '#e9e0cf' : '#3a2a1e');

export function Icon({ resource }: { resource: Good }) {
  return (
    <svg className="sfb-icon" viewBox="0 0 10 10" aria-hidden="true">
      <ResourceArt resource={resource} />
    </svg>
  );
}
