import type { Sound } from '@vibey/engine';
import { useEffect, useRef } from 'react';
import type { News } from './index.ts';

/** Several things can happen at once when time runs out. A few of them are enough. */
const MOST_SOUNDS = 4;

const later = (sound: Sound, by: number): Sound =>
  sound.map((note) => ({ ...note, at: (note.at ?? 0) + by }));
const notes = (...pitches: number[]): Sound =>
  pitches.map((from, i) => ({ wave: 'triangle', from, at: i * 0.08, length: 0.16 }));

/** A card landing on the table. */
const snap: Sound = [
  { wave: 'noise', from: 2400, length: 0.06, volume: 0.5 },
  { wave: 'triangle', from: 300, to: 130, length: 0.09, volume: 0.3 },
];
const flicks = (count: number): Sound =>
  Array.from({ length: Math.min(count, 5) }, (_, i) => ({
    wave: 'noise',
    from: 3200 - i * 150,
    at: i * 0.07,
    length: 0.07,
    volume: 0.3,
  }));
const coins: Sound = [0, 0.07, 0.15].map((at, i) => ({
  wave: 'sine',
  from: 1500 + i * 260,
  at,
  length: 0.12,
  volume: 0.25,
}));
const knock: Sound = [0, 0.12].map((at) => ({
  wave: 'triangle',
  from: 220,
  to: 90,
  at,
  length: 0.12,
  volume: 0.35,
}));
const whoosh: Sound = [{ wave: 'noise', from: 700, length: 0.3, volume: 0.3 }];
const ouch: Sound = [{ wave: 'triangle', from: 200, to: 75, length: 0.5, volume: 0.35 }];
/** Someone has to answer. */
const alarm: Sound = [0, 0.16, 0.32].map((at) => ({
  wave: 'triangle',
  from: 620,
  to: 520,
  at,
  length: 0.13,
  volume: 0.4,
}));
const refusal: Sound = [
  { wave: 'square', from: 300, length: 0.14, volume: 0.09 },
  { wave: 'square', from: 200, at: 0.17, length: 0.3, volume: 0.09 },
];
const shuffle: Sound = Array.from({ length: 12 }, (_, i) => ({
  wave: 'noise',
  from: 1800 + (i % 3) * 500,
  at: i * 0.035,
  length: 0.05,
  volume: 0.3,
}));

/** What this player hears when something happens. */
export function soundOf(news: News, seat: number): Sound {
  switch (news.type) {
    case 'start':
    case 'reshuffle':
      return shuffle;
    case 'draw':
      return flicks(news.count);
    case 'bank':
      return coins;
    case 'place':
    case 'move':
    case 'fresh':
    case 'discard':
      return snap;
    case 'build':
      return knock;
    case 'complete':
      return later(notes(523, 659, 784, 1047), 0.15);
    case 'charge': {
      const isMine = news.seat !== seat && (news.victim === null || news.victim === seat);
      return [...snap, ...later(isMine && seat >= 0 ? alarm : notes(392, 523), 0.12)];
    }
    case 'want':
      return [...snap, ...later(news.victim === seat ? alarm : notes(392, 523), 0.12)];
    case 'paid':
      return coins;
    case 'took':
      return news.victim === seat ? [...whoosh, ...ouch] : whoosh;
    case 'noWay':
      return [...snap, ...later(refusal, 0.1)];
    case 'timeout':
      return [{ wave: 'square', from: 150, length: 0.35, volume: 0.07 }];
    case 'leave':
      return [{ wave: 'sine', from: 440, to: 220, length: 0.4 }];
    default:
      return [];
  }
}

/** Plays what happened since the last update. Nothing sounds for what was there from the start. */
export function useSounds(news: News[], seat: number, playSound: (sound: Sound) => void) {
  const heard = useRef(news.at(-1)?.id ?? 0);
  useEffect(() => {
    const unheard = news.filter(({ id }) => id > heard.current);
    heard.current = news.at(-1)?.id ?? 0;
    const sounds = unheard.map((item) => soundOf(item, seat)).filter((sound) => sound.length > 0);
    if (sounds.length > 0) {
      playSound(sounds.slice(-MOST_SOUNDS).flatMap((sound, i) => later(sound, i * 0.15)));
    }
  }, [news, seat, playSound]);
}
