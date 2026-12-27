import { colorOf, outlineOf } from './art.tsx';

// Drawn 100 times larger than on the map, like the scenes.
const outline = { strokeWidth: 2.4, strokeLinejoin: 'round' } as const;

/** The player's color, and the same color in shade. */
const paint = (seat: number) => {
  const color = colorOf(seat);
  return { color, shade: `color-mix(in srgb, ${color} 80%, #1c1420)` };
};

/** Its middle is at 0,0. All of it has the player's color, so it's clear whose it is. */
export function Settlement({ seat }: { seat: number }) {
  const { color, shade } = paint(seat);
  return (
    <>
      <ellipse cx="4" cy="18" rx="27" ry="7" opacity=".25" />
      <g {...outline} stroke={outlineOf(seat)}>
        <path d="M-20-4-9-19 2-4V18h-22z" fill={color} />
        <path d="M2-4h20V18H2z" fill={shade} />
        <path d="M-9-25H13L26-4H2z" fill={color} />
        <path d="M-9-25-24-3l5 3 11-15L-1 0l3-4z" fill={shade} />
        <path d="M-13 18V6h8v12z" fill="#7b4e2a" />
        <path d="M9 3h7v7H9z" fill="#ffd66b" />
      </g>
    </>
  );
}

export function City({ seat }: { seat: number }) {
  const { color, shade } = paint(seat);
  return (
    <>
      <ellipse cx="2" cy="21" rx="37" ry="8" opacity=".25" />
      <g {...outline} stroke={outlineOf(seat)}>
        <path d="M-32-7v-10h7v5h7v-5h7v5h7v-5h8V-7z" fill={color} />
        <path d="M-32-8H6v29h-38z" fill={color} />
        <path d="M4-24h24v45H4z" fill={shade} />
        <path d="M-1-22 16-50 33-22z" fill={color} />
        <path d="M-20 21V8q7-9 14 0v13z" fill="#7b4e2a" />
        <path d="M12-13h8v11h-8z" fill="#ffd66b" />
        <path d="M16-50v-14l14 5-14 5" fill={color} />
      </g>
    </>
  );
}

/** The robber, the Rogue and the Merchant. Each stands around 0,0. */
export const FIGURES = {
  robber: (
    <>
      <ellipse cy="33" rx="21" ry="6" opacity=".3" />
      <path d="M-19 33Q-18 6-8 0a13 13 0 1 1 16 0Q18 6 19 33z" fill="#2f2a35" />
      <path d="M-12-14q12-7 24 0v7q-12 5-24 0z" fill="#6a5f77" />
      <path d="M-4-10h0M5-10h0" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  rogue: (
    <>
      <ellipse cy="33" rx="21" ry="6" opacity=".3" />
      <path d="M-19 33Q-18 8-8 0H8Q18 8 19 33z" fill="#a3123a" />
      <circle cy="-8" r="11" fill="#f0c9a0" />
      <path d="M-11-9H11v6q-11 5-22 0z" fill="#3a2a1e" />
      <path d="M-4-6h0M5-6h0" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <path d="M-23-13q23-8 46 0-4-7-11-7L7-36H-7l-5 16q-7 0-11 7z" fill="#a3123a" />
    </>
  ),
  merchant: (
    <>
      <ellipse cy="24" rx="23" ry="5" opacity=".3" />
      <path
        d="M-8-12-14-25H14L8-12C21-4 26 7 23 16 21 25 12 25 0 25S-21 25-23 16C-26 7-21-4-8-12z"
        fill="#0b8a80"
      />
      <path d="M-9-12H9" stroke="#f0b43c" strokeWidth="5" strokeLinecap="round" />
      <circle cy="8" r="8" fill="#f0b43c" />
    </>
  ),
};
