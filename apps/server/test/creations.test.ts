import type { Creation, Game } from '@vibey/engine';
import type { RoomView } from '@vibey/protocol';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

/** A game whose decks are made by players. A deck says how many can play, and 0 is unfinished. */
const decks: Game = {
  ...(highCard as Game),
  id: 'decks',
  options: [
    {
      id: 'deck',
      type: 'choice',
      name: 'Deck',
      description: '',
      default: 0,
      choices: [{ value: 0, label: 'Usual' }],
      creations: true,
    },
  ],
  creations: {
    name: 'deck',
    blank: 0,
    parse: (input) => (typeof input === 'number' ? input : undefined),
    problems: (data) => (data === 0 ? ['Empty'] : []),
  },
  playersFor: ({ deck }) => ({ min: 2, max: typeof deck === 'object' ? Number(deck.data) : 4 }),
};
const server = createServer(testConfig, { games: [decks, highCard as Game] });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const signUp = (...names: string[]) =>
  Promise.all(names.map((name) => newPlayer(base, name))) as Promise<[Player, Player, Player]>;
const listOf = async (player: Player): Promise<Creation[]> =>
  (await player.made.get('?game=decks')).json();
async function make(player: Player, name: string, data: unknown): Promise<Creation> {
  const res = await player.made.post('', { gameId: 'decks', name, data });
  expect(res.status).toBe(201);
  return res.json();
}

test('players can save, change and delete what they make, and nobody else can', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const { id, savedAt } = await make(ana, '  Big deck ', 0);
  expect(await listOf(ana)).toEqual([{ id, name: 'Big deck', data: 0, savedAt }]);
  expect(await listOf(ben)).toEqual([]);
  expect((await ben.made.get(`/${id}`)).status).toBe(404);
  expect((await ben.made.post(`/${id}`, { name: 'Mine', data: 3 })).status).toBe(404);
  await ben.made.post(`/${id}/delete`);

  const saved = await ana.made.post(`/${id}`, { name: 'Better', data: 3 });
  expect(await saved.json()).toMatchObject({ id, name: 'Better', data: 3 });
  expect(await (await ana.made.get(`/${id}`)).json()).toMatchObject({ name: 'Better', data: 3 });
  await ana.made.post(`/${id}/delete`);
  expect(await listOf(ana)).toEqual([]);
});

test('what players make needs a name and has to make sense to the game', async () => {
  const [ana] = await signUp('ana');
  for (const body of [
    { gameId: 'decks', name: '  ', data: 1 },
    { gameId: 'decks', name: 'x'.repeat(41), data: 1 },
    { gameId: 'decks', name: 'Bad', data: 'nonsense' },
    { gameId: 'high-card', name: 'Not for this game', data: 1 },
  ]) {
    expect((await ana.made.post('', body)).status).toBe(400);
  }
  expect((await fetch(`${base}/api/creations?game=decks`)).status).toBe(401);
});

test('a room keeps its own copy of what the host chose', async () => {
  const [ana, ben, cas] = await signUp('ana', 'ben', 'cas');
  const { code } = (await (await ana.post('', { gameId: 'decks', isPublic: false })).json()) as {
    code: string;
  };
  const choose = (value: unknown) => ana.post(`/${code}/options`, { id: 'deck', value });
  const room = async (): Promise<RoomView> => (await ben.get(`/${code}`)).json();
  const [three, two, unfinished, bens] = await Promise.all([
    make(ana, 'Three', 3),
    make(ana, 'Two', 2),
    make(ana, 'Unfinished', 0),
    make(ben, 'Theirs', 3),
  ]);

  expect((await choose({ creation: unfinished.id })).status).toBe(409);
  expect((await choose({ creation: bens.id })).status).toBe(404);
  // Only the server may say what is in it.
  expect((await choose({ ...three, data: 50 })).status).toBe(400);
  expect((await choose({ creation: three.id })).status).toBe(200);
  expect(await room()).toMatchObject({ maxPlayers: 3, options: { deck: three } });

  // Changing or deleting it leaves the room as it is.
  await ana.made.post(`/${three.id}`, { name: 'Changed', data: 9 });
  await ana.made.post(`/${three.id}/delete`);
  expect((await room()).options.deck).toEqual(three);

  for (const player of [ben, cas]) expect((await player.post(`/${code}/join`)).status).toBe(200);
  expect((await choose({ creation: two.id })).status).toBe(409);
  expect((await choose(0)).status).toBe(200);
  expect((await room()).maxPlayers).toBe(4);
});
