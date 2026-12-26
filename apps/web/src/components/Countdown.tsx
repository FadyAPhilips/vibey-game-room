import type { MatchView } from '@vibey/protocol';
import { useEffect, useState } from 'react';

const HURRY_MS = 10_000;

/** The time left, counting down by itself between updates from the server. */
export function Countdown({ match }: { match: MatchView }) {
  const [left, setLeft] = useState(match.timeLeft);

  // Every update is a new match, with the server's own idea of the time left.
  useEffect(() => {
    const { timeLeft, paused } = match;
    setLeft(timeLeft);
    if (timeLeft === null || paused) return;
    const end = performance.now() + timeLeft;
    const timer = setInterval(() => setLeft(Math.max(0, end - performance.now())), 200);
    return () => clearInterval(timer);
  }, [match]);

  if (left === null) return null;
  const seconds = Math.ceil(left / 1000);
  const shown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <span
      role="timer"
      aria-label="Time left"
      className={left <= HURRY_MS && !match.paused ? 'countdown hurry' : 'countdown'}
    >
      {shown}
    </span>
  );
}
