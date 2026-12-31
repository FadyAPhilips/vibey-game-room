import type { Game, Preset } from '@vibey/engine';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

/** A game with one larger option, of which only the size matters. */
const stacks: Game = {
  ...(highCard as Game),
  id: 'stacks',
  options: [
    {
      id: 'stack',
      type: 'data',
      noun: 'stack',
      name: 'Stack',
      description: '',
      default: { size: 1 },
      parse: (input) => {
        const { size } = (input ?? {}) as { size?: unknown };
        return typeof size === 'number' ? { size } : undefined;
      },
    },
    { id: 'fast', type: 'switch', name: 'Fast', description: '', default: false },
  ],
};
const server = createServer(testConfig, { games: [stacks] });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const signUp = (...names: string[]) =>
  Promise.all(names.map((name) => newPlayer(base, name))) as Promise<[Player, Player]>;
const listOf = async (player: Player): Promise<Preset[]> =>
  (await player.presets.get('?game=stacks&option=stack')).json();
const save = (player: Player, name: string, value: unknown, optionId = 'stack') =>
  player.presets.post('', { gameId: 'stacks', optionId, name, value });

test('players can save, replace and delete choices, and nobody else sees them', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const res = await save(ana, ' Tall ', { size: 9, extra: 'dropped' });
  expect(res.status).toBe(201);
  const tall = (await res.json()) as Preset;
  expect(tall).toEqual({ id: tall.id, name: 'Tall', value: { size: 9 } });
  await save(ana, 'Small', { size: 2 });
  // The same name again replaces it.
  await save(ana, 'Tall', { size: 10 });
  expect(await listOf(ana)).toMatchObject([
    { name: 'Small', value: { size: 2 } },
    { id: tall.id, name: 'Tall', value: { size: 10 } },
  ]);
  expect(await listOf(ben)).toEqual([]);
  await ben.presets.post(`/${tall.id}/delete`);
  expect(await listOf(ana)).toHaveLength(2);
  await ana.presets.post(`/${tall.id}/delete`);
  expect(await listOf(ana)).toHaveLength(1);
});

test('only a named choice that the game allows can be saved, and not without end', async () => {
  const [ana] = await signUp('ana');
  for (const [name, value, option] of [
    [' ', { size: 1 }],
    ['x'.repeat(41), { size: 1 }],
    ['Bad', { size: 'big' }],
    ['Bad', null],
    ['Not for this option', true, 'fast'],
    ['No such option', { size: 1 }, 'nothing'],
  ] as const) {
    expect((await save(ana, name, value, option)).status).toBe(400);
  }
  expect((await fetch(`${base}/api/presets?game=stacks&option=stack`)).status).toBe(401);
  const saved = await Promise.all(
    Array.from({ length: 50 }, (_, i) => save(ana, `Number ${i}`, { size: i })),
  );
  expect(saved.every(({ status }) => status === 201)).toBe(true);
  expect((await save(ana, 'One more', { size: 1 })).status).toBe(409);
  expect((await save(ana, 'Number 1', { size: 5 })).status).toBe(201);
});

test('a room uses a choice after the game has checked it', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const { code } = (await (await ana.post('', { gameId: 'stacks', isPublic: false })).json()) as {
    code: string;
  };
  const choose = (player: Player, value: unknown, id = 'stack') =>
    player.post(`/${code}/options`, { id, value });
  const chosen = async () => (await (await ben.get(`/${code}`)).json()).options;
  expect(await chosen()).toEqual({ stack: { size: 1 }, fast: false });
  expect((await choose(ana, { size: 4, extra: 'dropped' })).status).toBe(200);
  expect(await chosen()).toEqual({ stack: { size: 4 }, fast: false });
  expect((await choose(ana, { size: 'big' })).status).toBe(400);
  // Pretending to be something saved doesn't get around the check.
  expect((await choose(ana, { savedAt: 1, data: 1 }, 'fast')).status).toBe(400);
  await ben.post(`/${code}/join`);
  expect((await choose(ben, { size: 2 })).status).toBe(403);
  expect(await chosen()).toEqual({ stack: { size: 4 }, fast: false });
});
