import type { Sound } from '@vibey/engine';
import { useEffect, useRef } from 'react';
import type { News } from './index.ts';

const later = (sound: Sound, by: number): Sound =>
  sound.map((note) => ({ ...note, at: (note.at ?? 0) + by }));
const notes = (...pitches: number[]): Sound =>
  pitches.map((from, i) => ({ wave: 'triangle', from, at: i * 0.08, length: 0.16 }));

const snap: Sound = [
  { wave: 'noise', from: 2400, length: 0.06, volume: 0.5 },
  { wave: 'triangle', from: 300, to: 130, length: 0.09, volume: 0.3 },
];
const shuffle: Sound = Array.from({ length: 12 }, (_, i) => ({
  wave: 'noise',
  from: 1800 + (i % 3) * 500,
  at: i * 0.035,
  length: 0.05,
  volume: 0.3,
}));
/** Cards being pulled together. */
const sweep: Sound = [{ wave: 'noise', from: 1500, to: 500, length: 0.18, volume: 0.25 }];
const ouch: Sound = [{ wave: 'triangle', from: 200, to: 75, length: 0.5, volume: 0.35 }];

/** What this player hears when something happens. */
export function soundOf(news: News, seat: number): Sound {
  const isMine = news.seat === seat;
  switch (news.type) {
    case 'deal':
      return shuffle;
    case 'announce':
      return later(notes(523, 659), 0.45);
    case 'play':
      return snap;
    case 'trick':
      if (isMine && news.points < 0) return later([...sweep, ...ouch], 0.2);
      return later([...sweep, ...(isMine && news.points > 0 ? notes(659, 784) : [])], 0.2);
    case 'out':
      return later(isMine ? notes(523, 659, 784, 1047) : notes(659, 523), 0.15);
    case 'timeout':
      return [{ wave: 'square', from: 150, length: 0.35, volume: 0.07 }];
    case 'pass':
      return [];
  }
}

/** Plays what happened since the last update. Nothing sounds for what was there from the start. */
export function useSounds(news: News[], seat: number, playSound: (sound: Sound) => void) {
  const heard = useRef(news.at(-1)?.id ?? 0);
  useEffect(() => {
    const unheard = news.filter(({ id }) => id > heard.current);
    heard.current = news.at(-1)?.id ?? 0;
    if (unheard.length > 0) playSound(unheard.flatMap((item) => soundOf(item, seat)));
  }, [news, seat, playSound]);
}
