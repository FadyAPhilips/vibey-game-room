import type { Countdown } from '@vibey/engine';

/**
 * The turn timer of a match, saved with it. Only the last countdown runs. The ones before it wait,
 * such as a player's turn while others discard.
 */
export interface Clock {
  countdowns: { id: string; left: number }[];
  /** When the last countdown started running, or null while stopped. Times are in milliseconds. */
  startedAt: number | null;
}

/** Null when nothing is being timed. */
export function timeLeft(clock: Clock | null, now: number): number | null {
  const running = clock?.countdowns.at(-1);
  if (!clock || !running) return null;
  const passed = clock.startedAt === null ? 0 : now - clock.startedAt;
  return Math.max(0, running.left - passed);
}

export function stopClock(clock: Clock | null, now: number): Clock | null {
  const left = timeLeft(clock, now);
  if (!clock || left === null) return null;
  const countdowns = clock.countdowns.map((countdown, i, all) =>
    i === all.length - 1 ? { ...countdown, left } : countdown,
  );
  return { countdowns, startedAt: null };
}

/** Continues a stopped clock. A running one goes back to where it was after the last move. */
export const startClock = (clock: Clock | null, now: number): Clock | null =>
  clock && { ...clock, startedAt: now };

/** Follows the game after a move: countdowns it still wants carry on, and new ones start full. */
export function updateClock(clock: Clock | null, wanted: Countdown[], now: number): Clock | null {
  if (wanted.length === 0) return null;
  const saved = stopClock(clock, now)?.countdowns ?? [];
  return {
    countdowns: wanted.map(
      ({ id, seconds }) => saved.find((found) => found.id === id) ?? { id, left: seconds * 1000 },
    ),
    startedAt: now,
  };
}
