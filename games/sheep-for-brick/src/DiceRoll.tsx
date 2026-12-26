import { useEffect, useState } from 'react';
import type { Dice } from './dice.ts';

/** Which of the nine places on a die have a dot, by number. */
const DOTS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

function Die({ value }: { value: number }) {
  return (
    <svg className="sfb-big-die" viewBox="0 0 10 10" aria-hidden="true">
      <rect x=".3" y=".3" width="9.4" height="9.4" rx="1.8" />
      {DOTS[value]?.map((dot) => (
        <circle key={dot} cx={2.4 + (dot % 3) * 2.6} cy={2.4 + Math.floor(dot / 3) * 2.6} r=".95" />
      ))}
    </svg>
  );
}

const anySide = () => Math.floor(Math.random() * 6) + 1;

/** Two dice that tumble, and then show the result. */
export function DiceRoll({ dice }: { dice: Dice }) {
  const [sides, setSides] = useState<Dice>(() => [anySide(), anySide()]);
  useEffect(() => {
    const tumble = setInterval(() => setSides([anySide(), anySide()]), 80);
    const land = setTimeout(() => {
      clearInterval(tumble);
      setSides(dice);
    }, 650);
    return () => {
      clearInterval(tumble);
      clearTimeout(land);
    };
  }, [dice]);
  return (
    <div className="sfb-rolling" aria-hidden="true">
      <Die value={sides[0]} />
      <Die value={sides[1]} />
    </div>
  );
}
