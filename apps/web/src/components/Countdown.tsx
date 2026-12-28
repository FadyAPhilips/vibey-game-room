import type { MatchView } from '@vibey/protocol';
import { useEffect, useRef, useState } from 'react';
import { playSound, TICK } from '../sound.ts';

const HURRY_MS = 10_000;
const TICKING_SECONDS = 5;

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

  // Shown for a moment whenever an action gives this turn more time.
  const [added, setAdded] = useState(0);
  const { bonusTime } = match;
  const lastBonus = useRef(bonusTime);
  useEffect(() => {
    const more = bonusTime - lastBonus.current;
    lastBonus.current = bonusTime;
    setAdded(Math.max(0, more));
    if (more <= 0) return;
    const timer = setTimeout(() => setAdded(0), 2000);
    return () => clearTimeout(timer);
  }, [bonusTime]);

  const seconds = Math.ceil((left ?? 0) / 1000);
  const isMine = match.turn.includes(match.seat);
  useEffect(() => {
    if (isMine && seconds > 0 && seconds <= TICKING_SECONDS) playSound(TICK);
  }, [isMine, seconds]);

  if (left === null) return null;
  const shown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <span
      role="timer"
      aria-label="Time left"
      className={left <= HURRY_MS && !match.paused ? 'countdown hurry' : 'countdown'}
    >
      {shown}
      {added > 0 && (
        <span key={bonusTime} className="added-time">
          +{added}s
        </span>
      )}
    </span>
  );
}
