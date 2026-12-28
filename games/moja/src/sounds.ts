import type { Sound } from '@vibey/engine';
import { useEffect, useRef } from 'react';
import type { News } from './index.ts';
import { aboutSpecial } from './specials.ts';

/** More cards than this sound the same. */
const MOST_FLICKS = 6;

const later = (sound: Sound, by: number): Sound =>
  sound.map((note) => ({ ...note, at: (note.at ?? 0) + by }));
const notes = (...pitches: number[]): Sound =>
  pitches.map((from, i) => ({ wave: 'triangle', from, at: i * 0.08, length: 0.16 }));

/** A card landing on the table. */
const snap: Sound = [
  { wave: 'noise', from: 2400, length: 0.06, volume: 0.5 },
  { wave: 'triangle', from: 300, to: 130, length: 0.09, volume: 0.3 },
];
/** Cards sliding off the pile, one after another. */
const flicks = (count: number): Sound =>
  Array.from({ length: Math.min(count, MOST_FLICKS) }, (_, i) => ({
    wave: 'noise',
    from: 3200 - i * 150,
    at: i * 0.07,
    length: 0.07,
    volume: 0.3,
  }));
const shuffle: Sound = Array.from({ length: 12 }, (_, i) => ({
  wave: 'noise',
  from: 1800 + (i % 3) * 500,
  at: i * 0.035,
  length: 0.05,
  volume: 0.3,
}));
const hop: Sound = [0, 0.13].map((at) => ({
  wave: 'sine',
  from: 420,
  to: 840,
  at,
  length: 0.11,
}));
const turnAround: Sound = [
  { wave: 'sine', from: 420, to: 900, length: 0.16 },
  { wave: 'sine', from: 900, to: 420, at: 0.16, length: 0.2 },
];
const ouch: Sound = [{ wave: 'triangle', from: 200, to: 75, length: 0.5, volume: 0.35 }];
/** Rises as the stack grows. */
const warning = (count: number): Sound => {
  const from = 160 + Math.min(count, 24) * 14;
  return [0, 0.14].map((at) => ({ wave: 'square', from, at, length: 0.12, volume: 0.06 }));
};

function soundOfPlay(news: News & { type: 'play' }, seat: number): Sound {
  const { card, copied, waiting, missed, drew } = news;
  const { face } = copied ?? card;
  const effects: Sound[] = [];
  if (news.jumpedIn) effects.push(notes(880, 1175));
  if (news.swapped !== null || news.passed || news.dealt) effects.push(shuffle);
  if (news.dropped > 0) effects.push(flicks(news.dropped));
  if (waiting) effects.push(warning(waiting.type === 'stack' ? waiting.count : 0));
  else if (face === 'reverse' || face === 'super reverse') effects.push(turnAround);
  else if (missed?.took === 0 || news.sentTo !== null) effects.push(hop);
  else if (face === 'wild') effects.push(notes(523, 659, 784, 988));
  else if (aboutSpecial(face)) effects.push(notes(392, 523, 659));

  const most = Math.max(0, missed?.took ?? 0, ...drew.map(({ count }) => count));
  if (most > 0) effects.push(flicks(most));
  const isHit = missed?.seat === seat || drew.some((one) => one.seat === seat && one.count > 0);
  if (isHit) effects.push(ouch);
  return [...snap, ...effects.flatMap((sound) => later(sound, 0.12))];
}

/** What this player hears when something happens. */
export function soundOf(news: News, seat: number): Sound {
  switch (news.type) {
    case 'play':
      return soundOfPlay(news, seat);
    case 'draw':
      return flicks(news.count);
    case 'take':
      return news.seat === seat ? [...flicks(news.count), ...ouch] : flicks(news.count);
    case 'call':
      return [
        { wave: 'triangle', from: 587, length: 0.14, volume: 0.3 },
        { wave: 'triangle', from: 880, at: 0.14, length: 0.4, volume: 0.3 },
      ];
    case 'catch':
      return [...notes(784, 622, 466), ...(news.victim === seat ? later(ouch, 0.25) : [])];
    case 'timeout':
      return [{ wave: 'square', from: 150, length: 0.35, volume: 0.07 }];
    case 'leave':
      return [{ wave: 'sine', from: 440, to: 220, length: 0.4 }];
    case 'round':
      return news.seat === seat ? notes(523, 659, 784, 1047) : notes(659, 523);
    case 'deal':
      return [...shuffle, ...later(shuffle, 0.45)];
    case 'keep':
      return [];
  }
}

/** Plays what happened since the last update. Nothing sounds for what was there from the start. */
export function useSounds(news: News[], seat: number, playSound: (sound: Sound) => void) {
  const heard = useRef(news.at(-1)?.id ?? 0);
  useEffect(() => {
    const unheard = news.filter(({ id }) => id > heard.current);
    heard.current = news.at(-1)?.id ?? 0;
    playSound(unheard.flatMap((item) => soundOf(item, seat)));
  }, [news, seat, playSound]);
}
