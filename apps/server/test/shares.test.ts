import type { Creation, Game, Preset } from '@vibey/engine';
import type { MatchHistory, RoomView, Shared } from '@vibey/protocol';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

/** Players can make tables for it, and save stacks. A match copies as the table with number 7. */
const tables: Game = {
  ...(highCard as Game),
  id: 'tables',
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
  ],
  creations: {
    name: 'table',
    blank: 0,
    parse: (input) => (typeof input === 'number' ? input : undefined),
    problems: () => [],
  },
  creationFrom: () => 7,
};
const server = createServer(testConfig, { games: [tables, highCard as Game] });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const signUp = (...names: string[]) =>
  Promise.all(names.map((name) => newPlayer(base, name))) as Promise<[Player, Player, Player]>;
const json = async <T>(res: Promise<Response>) => (await res).json() as Promise<T>;
const make = (player: Player, name: string, data: number) =>
  json<Creation>(player.made.post('', { gameId: 'tables', name, data }));
const save = (player: Player, name: string, size: number, path = '') =>
  player.presets.post(path, { gameId: 'tables', optionId: 'stack', name, value: { size } });
const tablesOf = (player: Player) => json<Creation[]>(player.made.get('?game=tables'));
const stacksOf = (player: Player) =>
  json<Preset[]>(player.presets.get('?game=tables&option=stack'));
const share = (player: Player, kind: string, id: string) =>
  json<{ code: string }>(player.shares.post('', { kind, id }));

test('whoever has the link can see and copy a creation, until its maker stops', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const { id } = await make(ana, 'Round', 3);
  expect((await ben.shares.post('', { kind: 'creation', id })).status).toBe(404);
  const { code } = await share(ana, 'creation', id);
  expect(await share(ana, 'creation', id)).toEqual({ code });

  const seen = { gameId: 'tables', optionId: null, name: 'Round', data: 3, by: 'ana' };
  expect(await json<Shared>(ana.shares.get(code))).toEqual({ ...seen, mine: id });
  expect(await json<Shared>(ben.shares.get(code))).toEqual({ ...seen, mine: null });
  expect((await fetch(`${base}/api/shares/${code}`)).status).toBe(401);
  // The link is not in what others get to see otherwise.
  expect(JSON.stringify(await tablesOf(ana))).not.toContain(code);

  // It follows what its maker saves, and copies don't.
  await ben.shares.post(`/${code}/copy`);
  await ana.made.post(`/${id}`, { name: 'Round', data: 4 });
  await ben.shares.post(`/${code}/copy`);
  const copies = await tablesOf(ben);
  expect(copies.map(({ name, data }) => [name, data])).toEqual([
    ['Round 2', 4],
    ['Round', 3],
  ]);
  await ben.made.post(`/${copies[0]?.id}`, { name: 'Mine', data: 9 });
  expect(await tablesOf(ana)).toMatchObject([{ id, name: 'Round', data: 4 }]);

  expect((await ben.shares.post('/stop', { kind: 'creation', id })).status).toBe(404);
  expect((await ana.shares.post('/stop', { kind: 'creation', id })).status).toBe(200);
  expect((await ben.shares.get(code)).status).toBe(404);
  expect((await ben.shares.post(`/${code}/copy`)).status).toBe(404);
  expect(await tablesOf(ben)).toHaveLength(2);

  const again = await share(ana, 'creation', id);
  expect(again.code).not.toBe(code);
  await ana.made.post(`/${id}/delete`);
  expect((await ben.shares.get(again.code)).status).toBe(404);
});

test('a copied preset never replaces one with the same name', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const { id } = await json<Preset>(save(ana, 'Tall', 9));
  await save(ben, 'Tall', 2);
  expect((await ben.shares.post('', { kind: 'preset', id })).status).toBe(404);
  expect((await ana.shares.post('', { kind: 'nothing', id })).status).toBe(400);
  const { code } = await share(ana, 'preset', id);
  expect(await json<Shared>(ben.shares.get(code))).toEqual({
    gameId: 'tables',
    optionId: 'stack',
    name: 'Tall',
    data: { size: 9 },
    by: 'ana',
    mine: null,
  });
  await ben.shares.post(`/${code}/copy`);
  expect(await stacksOf(ben)).toMatchObject([
    { name: 'Tall', value: { size: 2 } },
    { name: 'Tall 2', value: { size: 9 } },
  ]);
});

test('a preset can be changed and renamed, but only by its owner', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const { id } = await json<Preset>(save(ana, 'Tall', 9, '/new'));
  await save(ana, 'Small', 1, '/new');
  expect((await save(ana, 'Tall', 1, '/new')).status).toBe(409);
  const change = (player: Player, name: string, value: unknown) =>
    player.presets.post(`/${id}`, { name, value });
  expect((await change(ana, 'Taller', { size: 12 })).status).toBe(200);
  expect(await json(ana.presets.get(`/${id}`))).toEqual({
    id,
    name: 'Taller',
    value: { size: 12 },
  });
  expect((await change(ana, 'Taller', { size: 13 })).status).toBe(200);
  expect((await change(ana, 'Small', { size: 12 })).status).toBe(409);
  expect((await change(ana, ' ', { size: 12 })).status).toBe(400);
  expect((await change(ana, 'Taller', { size: 'big' })).status).toBe(400);
  expect((await change(ben, 'Mine', { size: 1 })).status).toBe(404);
  expect((await ben.presets.get(`/${id}`)).status).toBe(404);
  expect(await stacksOf(ana)).toMatchObject([
    { name: 'Small', value: { size: 1 } },
    { id, name: 'Taller', value: { size: 13 } },
  ]);
});

test('players can copy what they played on, and others cannot', async () => {
  const [ana, ben, cas] = await signUp('ana', 'ben', 'cas');
  const play = async (gameId: string) => {
    const { code } = await json<RoomView>(ana.post('', { gameId, isPublic: false }));
    await ben.enter(code);
    expect((await ana.post(`/${code}/start`)).status).toBe(200);
    // Ends the match early, which counts as well.
    await ben.post(`/${code}/leave`);
  };
  await play('high-card');
  await play('tables');
  const historyOf = (viewer: Player) => json<MatchHistory>(viewer.players.get(`${ana.id}/matches`));
  const { matches } = await historyOf(ana);
  expect(matches.map(({ gameId, canCopy }) => [gameId, canCopy])).toEqual([
    ['tables', true],
    ['high-card', false],
  ]);
  const [played, plain] = matches;
  const copy = (player: Player, matchId = played?.id) =>
    player.made.post('/played', { matchId, name: 'Played' });
  expect((await copy(ben)).status).toBe(201);
  expect((await copy(ben)).status).toBe(201);
  expect((await tablesOf(ben)).map(({ name, data }) => [name, data])).toEqual([
    ['Played 2', 7],
    ['Played', 7],
  ]);
  expect((await copy(cas)).status).toBe(404);
  expect((await copy(ana, plain?.id)).status).toBe(404);

  // A friend who wasn't there sees the match, without the copy.
  await ana.friends.post('/request', {
    code: (await json<{ linkCode: string }>(cas.friends.get())).linkCode,
  });
  await cas.friends.post('/request', { playerId: ana.id });
  expect((await historyOf(cas)).matches.map(({ canCopy }) => canCopy)).toEqual([false, false]);
});
