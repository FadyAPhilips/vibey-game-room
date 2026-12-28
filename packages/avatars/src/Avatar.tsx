import { type ReactNode, useId } from 'react';
import { type Animal, addressOf, isAnimal, type Picture } from './index.ts';

const DARK = '#2b211b';
const CREAM = '#fff4e2';

/** Two eyes, the same distance from the middle. */
function Eyes({ x, y, r = 4, fill = DARK }: { x: number; y: number; r?: number; fill?: string }) {
  return (
    <g fill={fill}>
      <circle cx={-x} cy={y} r={r} />
      <circle cx={x} cy={y} r={r} />
    </g>
  );
}

/** Drawn for this site. Each has its middle at 0,0 and fits in a circle with a radius of 50. */
const FACES: Record<Animal, { background: string; face: ReactNode }> = {
  sheep: {
    background: '#a8d272',
    face: (
      <>
        <path
          d="M-30 8a16 16 0 0 1 2-30 20 20 0 0 1 30-9 20 20 0 0 1 28 12 16 16 0 0 1 0 28z"
          fill="#fffaf0"
        />
        <ellipse cy="8" rx="19" ry="25" fill="#4a3d35" />
        <path d="M-18-4q-18-4-20 8 12 6 20 0zM18-4q18-4 20 8-12 6-20 0z" fill="#4a3d35" />
        <Eyes x={8} y={4} fill="#fff" />
        <path
          d="M-18-16a10 10 0 0 1 12-10 10 10 0 0 1 14 0 10 10 0 0 1 11 10q-18 8-37 0z"
          fill="#fffaf0"
        />
      </>
    ),
  },
  fox: {
    background: '#8fc7d6',
    face: (
      <>
        <path d="M-36-34-12-20H12L36-34 34 4 0 36-34 4z" fill="#e8772e" />
        <path d="M-34 4-8 6 0 36zM34 4 8 6 0 36z" fill={CREAM} />
        <Eyes x={13} y={-3} />
        <circle cy="31" r="6" fill={DARK} />
      </>
    ),
  },
  bear: {
    background: '#f3cf72',
    face: (
      <>
        <circle cx="-25" cy="-24" r="13" fill="#7c5233" />
        <circle cx="25" cy="-24" r="13" fill="#7c5233" />
        <circle cy="3" r="34" fill="#8f6240" />
        <ellipse cy="15" rx="17" ry="13" fill="#e4c39c" />
        <Eyes x={13} y={-5} />
        <ellipse cy="10" rx="6" ry="4.5" fill={DARK} />
      </>
    ),
  },
  owl: {
    background: '#b7a5dd',
    face: (
      <>
        <path d="M-30-34-14-24H14L30-34 34 10Q30 38 0 40-30 38-34 10z" fill="#6d5747" />
        <Eyes x={14} y={-6} r={15} fill={CREAM} />
        <Eyes x={13} y={-6} r={7} />
        <path d="M-6 6H6L0 17z" fill="#f0a63a" />
      </>
    ),
  },
  cat: {
    background: '#f2a7a0',
    face: (
      <>
        <path d="M-33-36-10-24H10L33-36 35 6Q30 34 0 35-30 34-35 6z" fill="#6f7685" />
        <path d="M-28-26-16-21-27-10zM28-26 16-21 27-10z" fill="#f2a7a0" />
        <Eyes x={14} y={0} r={7} fill="#f7dc6b" />
        <Eyes x={14} y={0} r={3.5} />
        <path d="M-5 13H5L0 19z" fill="#f2a7a0" />
        <path
          d="M0 19q-5 8-11 4M0 19q5 8 11 4"
          fill="none"
          stroke={DARK}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </>
    ),
  },
  frog: {
    background: '#f6e3a1',
    face: (
      <>
        <Eyes x={20} y={-20} r={14} fill="#5fa84f" />
        <ellipse cy="6" rx="38" ry="28" fill="#5fa84f" />
        <Eyes x={20} y={-21} r={9} fill="#fff" />
        <Eyes x={20} y={-20} r={5} />
        <path
          d="M-22 12q22 18 44 0"
          fill="none"
          stroke="#2f6330"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <Eyes x={29} y={6} r={5} fill="#f0988f" />
      </>
    ),
  },
  rabbit: {
    background: '#9ad0b4',
    face: (
      <>
        <path d="M-6-14Q-28-22-22-46-6-44-3-16zM6-14Q28-22 22-46 6-44 3-16z" fill="#f7efe6" />
        <path d="M-9-19q-10-8-8-20 7 5 8 20zM9-19q10-8 8-20-7 5-8 20z" fill="#efb0b4" />
        <ellipse cy="10" rx="29" ry="27" fill="#f7efe6" />
        <Eyes x={12} y={5} />
        <path d="M-5 14H5L0 20z" fill="#e88d95" />
        <path d="M-5 24H5v8h-10z" fill="#fff" stroke="#c9bdb0" strokeWidth="1.5" />
      </>
    ),
  },
  pig: {
    background: '#8db9e8',
    face: (
      <>
        <path d="M-34-30-8-26-28-4zM34-30 8-26 28-4z" fill="#dd7f8c" />
        <circle cy="4" r="33" fill="#f3a5ad" />
        <Eyes x={15} y={-4} />
        <ellipse cy="13" rx="15" ry="11" fill="#dd7f8c" />
        <Eyes x={5} y={13} r={3} fill="#8c3f4d" />
      </>
    ),
  },
  panda: {
    background: '#a9d88f',
    face: (
      <>
        <Eyes x={26} y={-25} r={12} />
        <circle cy="3" r="34" fill="#fbf8f2" />
        <path
          d="M-22-8q8-8 14 1 1 12-9 13-10-2-5-14zM22-8q-8-8-14 1-1 12 9 13 10-2 5-14z"
          fill={DARK}
        />
        <Eyes x={13} y={-1} r={3} fill="#fff" />
        <ellipse cy="14" rx="6" ry="4.5" fill={DARK} />
        <path
          d="M-8 22q8 7 16 0"
          fill="none"
          stroke={DARK}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </>
    ),
  },
  penguin: {
    background: '#f7b977',
    face: (
      <>
        <circle r="37" fill="#2e3a4d" />
        <path
          d="M0-8C-8-24-28-18-27 4-26 24-12 33 0 33S26 24 27 4C28-18 8-24 0-8z"
          fill="#fbf8f2"
        />
        <Eyes x={12} y={-1} />
        <path d="M-9 8H9L0 20z" fill="#ef9330" />
      </>
    ),
  },
  lion: {
    background: '#8ccfc9',
    face: (
      <>
        <path
          d="M0-44 13-35 29-35 34-20 45-7 39 8 40 24 26 31 14 42 0 38-14 42-26 31-40 24-39 8-45-7-34-20-29-35-13-35z"
          fill="#b5611f"
        />
        <circle r="28" fill="#f2be5c" />
        <Eyes x={11} y={-4} />
        <ellipse cy="13" rx="13" ry="10" fill={CREAM} />
        <path d="M-6 5H6L0 12z" fill={DARK} />
      </>
    ),
  },
  koala: {
    background: '#f4c6d2',
    face: (
      <>
        <Eyes x={30} y={-13} r={16} fill="#8d99a8" />
        <Eyes x={30} y={-13} r={9} fill="#f3dfe3" />
        <ellipse cy="5" rx="29" ry="31" fill="#a5b0bd" />
        <Eyes x={14} y={-2} />
        <ellipse cy="10" rx="8" ry="12" fill="#3b3f4a" />
      </>
    ),
  },
};

/** A player's picture. It is always beside their name, so screen readers skip it. */
export function Avatar({
  picture,
  color = '#fbf6e9',
  className = 'avatar',
}: {
  picture: Picture;
  /** Of the ring around it, for games where players have a color. */
  color?: string;
  className?: string;
}) {
  const circle = useId();
  const animal = isAnimal(picture) ? FACES[picture] : undefined;
  return (
    <svg viewBox="-60 -60 120 120" className={className} aria-hidden="true">
      <circle r="58" fill={color} stroke="#1c1c1c" strokeWidth="3" />
      <circle r="49" fill={animal?.background ?? '#cfd8d3'} />
      {animal?.face}
      {!isAnimal(picture) && (
        <>
          <clipPath id={circle}>
            <circle r="49" />
          </clipPath>
          <image
            href={addressOf(picture)}
            x="-49"
            y="-49"
            width="98"
            height="98"
            clipPath={`url(#${circle})`}
          />
        </>
      )}
    </svg>
  );
}
