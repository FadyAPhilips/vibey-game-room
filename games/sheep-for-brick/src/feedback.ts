import type { Sound } from '@vibey/engine';
import { useEffect, useRef, useState } from 'react';
import type { View } from './index.ts';
import type { LogEntry } from './log.ts';
import { countCards } from './robber.ts';

/** How long the dice tumble before anyone sees what the roll did. */
const ROLL_MS = 1000;

export const lastRoll = (log: LogEntry[]) =>
  log.findLast((entry): entry is LogEntry & { type: 'roll' } => entry.type === 'roll');

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keeps showing the table as it was until the dice have landed. */
export function useRoll(view: View, status: string) {
  const roll = lastRoll(view.log);
  const [landed, setLanded] = useState(roll?.id);
  const [before, setBefore] = useState({ view, status });
  const isRolling = roll !== undefined && roll.id !== landed;

  useEffect(() => {
    if (!isRolling) return;
    const timer = setTimeout(() => setLanded(roll?.id), isCalm() ? 0 : ROLL_MS);
    return () => clearTimeout(timer);
  }, [isRolling, roll?.id]);

  if (isRolling) return { ...before, rolling: roll };
  if (before.view !== view || before.status !== status) setBefore({ view, status });
  return { view, status, rolling: null };
}

const rattle: Sound = [0, 0.09, 0.2, 0.28, 0.41, 0.52, 0.68, 0.74].map((at) => ({
  wave: 'noise',
  from: 1800 + 900 * Math.sin(at * 40),
  at,
  length: 0.06,
  volume: 0.5,
}));
const knock: Sound = [0, 0.12].map((at) => ({
  wave: 'triangle',
  from: 220,
  to: 90,
  at,
  length: 0.12,
  volume: 0.35,
}));
const notes = (...pitches: number[]): Sound =>
  pitches.map((from, i) => ({ wave: 'triangle', from, at: i * 0.08, length: 0.18 }));
const ominous: Sound = [{ wave: 'triangle', from: 180, to: 70, length: 0.7, volume: 0.35 }];
const whoosh: Sound = [{ wave: 'noise', from: 700, length: 0.3, volume: 0.3 }];

/** What this player hears when something happens. */
function soundOf(entry: LogEntry, seat: number): Sound | null {
  switch (entry.type) {
    case 'roll': {
      if (entry.dice[0] + entry.dice[1] === 7) return ominous;
      const gain = entry.gains[seat];
      return gain && countCards(gain) > 0 ? notes(587, 784) : null;
    }
    case 'build':
    case 'moved':
      return knock;
    case 'reshuffle':
      return rattle;
    case 'explore':
      return notes(523, 659, 880);
    case 'chaos':
      return rattle;
    case 'bank':
    case 'trade':
      return notes(784, 659, 784);
    case 'robber':
      return entry.victim === seat ? [...whoosh, ...ominous] : whoosh;
    case 'rogue':
      return entry.victim === seat ? [...whoosh, ...ominous] : whoosh;
    case 'merchant':
      return whoosh;
    case 'choose':
      return entry.seat === seat ? notes(587, 784) : null;
    case 'king':
    case 'reveal':
      return notes(523, 659, 784, 1047);
    case 'dethroned':
      return ominous;
    case 'award': {
      const fanfare =
        entry.award === 'road' ? notes(523, 659, 784, 1047) : notes(392, 392, 587, 784);
      return entry.from === seat ? [...fanfare, ...ominous] : fanfare;
    }
    case 'lost':
      return entry.seat === seat ? ominous : null;
    case 'buy':
      return whoosh;
    case 'play':
      return notes(392, 523, 659);
    case 'discard':
    case 'spoil':
      return whoosh;
    case 'deny':
      return entry.other === seat ? [...whoosh, ...ominous] : ominous;
    case 'thief':
    case 'spy':
    case 'masquerade':
      return entry.victim === seat ? [...whoosh, ...ominous] : whoosh;
    case 'tax':
      return entry.taken.some((one) => one.seat === seat) ? [...whoosh, ...ominous] : whoosh;
    case 'demolish':
      return entry.victim === seat ? [...knock, ...ominous] : knock;
    case 'festival':
      return notes(587, 784, 988);
    case 'survey':
      return rattle;
    default:
      return null;
  }
}

export function useSounds(
  log: LogEntry[],
  seat: number,
  isRolling: boolean,
  playSound: (sound: Sound) => void,
) {
  const heard = useRef(log.at(-1)?.id ?? 0);
  useEffect(() => {
    if (isRolling) playSound(rattle);
  }, [isRolling, playSound]);
  useEffect(() => {
    const news = log.filter((entry) => entry.id > heard.current);
    heard.current = log.at(-1)?.id ?? 0;
    // Several things can happen at once when time runs out. A few of them are enough.
    const sounds = news.slice(-3).flatMap((entry) => soundOf(entry, seat) ?? []);
    playSound(sounds);
  }, [log, seat, playSound]);
}
