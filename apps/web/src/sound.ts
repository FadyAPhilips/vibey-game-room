import type { Sound } from '@vibey/engine';

const MUTED_KEY = 'muted';
let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;
let muted = localStorage.getItem(MUTED_KEY) === 'yes';

export const isMuted = () => muted;
export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem(MUTED_KEY, value ? 'yes' : 'no');
}

// Browsers only allow sound once someone has clicked or typed on the page.
function unlock() {
  context ??= new AudioContext();
  if (context.state === 'suspended') context.resume();
}
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

function noiseIn(audio: AudioContext) {
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = noise;
  return source;
}

export function playSound(sound: Sound) {
  // Never saved up for later, as a late sound would only confuse.
  if (muted || context?.state !== 'running') return;
  for (const { wave, from, to = from, at = 0, length, volume = 0.15 } of sound) {
    const start = context.currentTime + at;
    const end = start + length;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(context.destination);
    if (wave === 'noise') {
      const source = noiseIn(context);
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = from;
      source.connect(filter).connect(gain);
      source.start(start, Math.random() * 0.5);
      source.stop(end);
    } else {
      const source = context.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, end);
      source.connect(gain);
      source.start(start);
      source.stop(end);
    }
  }
}

export const YOUR_TURN: Sound = [
  { wave: 'sine', from: 660, length: 0.18 },
  { wave: 'sine', from: 880, at: 0.13, length: 0.35 },
];
export const TICK: Sound = [{ wave: 'square', from: 1000, length: 0.05, volume: 0.05 }];
export const WON: Sound = [523, 659, 784, 1047].map((from, i) => ({
  wave: 'triangle',
  from,
  at: i * 0.14,
  length: i === 3 ? 0.9 : 0.25,
  volume: 0.25,
}));
export const GAME_OVER: Sound = [
  { wave: 'triangle', from: 523, length: 0.3 },
  { wave: 'triangle', from: 392, at: 0.2, length: 0.6 },
];
