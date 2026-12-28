import type { RoomLists, RoomView } from '@vibey/protocol';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

const trio = { ...highCard, id: 'trio', name: 'Trio', maxPlayers: 3 };
const start = () => createServer(testConfig, { games: [trio], graceMs: 150 });

const server = start();
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const signUp = (...names: string[]) => Promise.all(names.map((name) => newPlayer(base, name)));

async function openRoom(host: Player, isPublic = false) {
  const res = await host.post('', { gameId: 'trio', isPublic });
  expect(res.status).toBe(201);
  return ((await res.json()) as RoomView).code;
}
const view = async (player: Player, code: string): Promise<RoomView> =>
  (await player.get(`/${code}`)).json();
const names = (room?: RoomView) => room?.players.map((player) => player.name);

test('friends join by link and everyone sees it live', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  const screen = await ana.watch(code);
  expect(screen.allowed).toBe(true);

  expect((await ben.post(`/${code}/join`)).status).toBe(200);
  expect((await ben.post(`/${code}/join`)).status).toBe(200);
  await vi.waitFor(() => expect(names(screen.latest)).toEqual(['ana', 'ben']));

  const benScreen = await ben.watch(code);
  await vi.waitFor(() => expect(screen.latest?.players[1]?.online).toBe(true));
  benScreen.close();
  await vi.waitFor(() => expect(screen.latest?.players[1]?.online).toBe(false));
  screen.close();
});

test('a room never takes more players than the game allows, even at the same moment', async () => {
  const [host, ...others] = await signUp('host', 'p1', 'p2', 'p3', 'p4', 'p5');
  const code = await openRoom(host as Player);
  const results = await Promise.all(others.map((player) => player.post(`/${code}/join`)));
  expect(results.map((res) => res.status).sort()).toEqual([200, 200, 409, 409, 409]);
  expect((await view(host as Player, code)).players).toHaveLength(3);
});

test('only the host can manage the room', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  expect((await ben.post(`/${code}/remove`, { playerId: ana.id })).status).toBe(403);
  expect((await ben.post(`/${code}/host`, { playerId: ben.id })).status).toBe(403);
  expect((await ben.post(`/${code}/visibility`, { isPublic: true })).status).toBe(403);
  expect((await ana.post(`/${code}/remove`, { playerId: ana.id })).status).toBe(400);

  expect((await ana.post(`/${code}/host`, { playerId: ben.id })).status).toBe(200);
  expect((await view(ana, code)).hostId).toBe(ben.id);
});

test('a removed player is sent out and cannot come back', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  const benScreen = await ben.watch(code);
  await ana.post(`/${code}/remove`, { playerId: ben.id });
  await vi.waitFor(() => expect(benScreen.removed).toBe(true));
  await ben.post(`/${code}/leave`);
  expect((await ben.post(`/${code}/join`)).status).toBe(403);
  expect((await ben.watch(code)).allowed).toBe(false);
});

test('leaving passes the host role on, and the last player out closes the room', async () => {
  const [ana, ben, cat] = (await signUp('ana', 'ben', 'cat')) as [Player, Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  await cat.post(`/${code}/join`);
  const catScreen = await cat.watch(code);
  await ana.post(`/${code}/leave`);
  // Cat joined after Ben, but is the one actually here.
  expect((await view(ben, code)).hostId).toBe(cat.id);
  await cat.post(`/${code}/leave`);
  await vi.waitFor(() => expect(catScreen.removed).toBe(true));
  await ben.post(`/${code}/leave`);
  expect((await ben.get(`/${code}`)).status).toBe(404);
});

test('the host keeps the role through a quick refresh but not a long absence', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  const benScreen = await ben.watch(code);
  (await ana.watch(code)).close();
  const back = await ana.watch(code);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect((await view(ben, code)).hostId).toBe(ana.id);

  back.close();
  await vi.waitFor(() => expect(benScreen.latest?.hostId).toBe(ben.id));
  benScreen.close();
});

test('only active public rooms are listed, and private ones stay hidden', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const shown = await openRoom(ana, true);
  const hidden = await openRoom(ana, false);
  const empty = await openRoom(ana, true);
  const screens = [await ana.watch(shown), await ana.watch(hidden)];

  const lists = (await (await ben.get('?game=trio')).json()) as RoomLists;
  const open = lists.open.map((room) => room.code);
  expect(open).toContain(shown);
  expect(open).not.toContain(hidden);
  expect(open).not.toContain(empty);
  expect(lists.mine).toEqual([]);
  const mine = (await (await ana.get('')).json()) as RoomLists;
  expect(mine.mine.map((room) => room.code)).toEqual([shown, hidden, empty]);
  for (const screen of screens) screen.close();
});

test('rooms survive a server restart', async () => {
  const first = start();
  const ana = await newPlayer(await listen(first), 'ana');
  const code = await openRoom(ana);
  await first.close();
  // The main server stands in for the restarted one: same database, separate memory.
  const res = await fetch(`${base}/api/rooms/${code}`, { headers: { cookie: ana.cookie } });
  expect(names(await res.json())).toEqual(['ana']);
});

test('requests need a signed-in player and our own site', async () => {
  const [ana] = (await signUp('ana')) as [Player];
  expect((await fetch(`${base}/api/rooms`)).status).toBe(401);
  const foreign = await fetch(`${base}/api/rooms`, {
    method: 'POST',
    headers: { cookie: ana.cookie, origin: 'https://evil.example' },
    body: JSON.stringify({ gameId: 'trio', isPublic: true }),
  });
  expect(foreign.status).toBe(403);
  expect((await ana.post('', { gameId: 'nope', isPublic: true })).status).toBe(400);
  expect((await ana.post('', { gameId: 'trio' })).status).toBe(400);
});

test('the host can close a room for everyone', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  expect((await ben.post(`/${code}/close`)).status).toBe(403);
  await ana.post(`/${code}/start`);
  expect((await ana.post(`/${code}/close`)).status).toBe(200);
  expect((await ben.get(`/${code}`)).status).toBe(404);
  expect(((await (await ana.get('')).json()) as RoomLists).mine).toEqual([]);
});

test('everyone in a room sees a new profile picture, and only the drawn ones are allowed', async () => {
  const [ana, ben] = (await signUp('ana', 'ben')) as [Player, Player];
  const code = await openRoom(ana);
  await ben.post(`/${code}/join`);
  const screens = await Promise.all([ana.watch(code), ben.watch(code)]);
  const pictureOf = (room?: RoomView) =>
    room?.players.find((player) => player.id === ben.id)?.picture;

  for (const picture of ['owl', 'fox']) {
    expect((await ben.setPicture(picture)).status).toBe(200);
    for (const screen of screens) {
      await vi.waitFor(() => expect(pictureOf(screen.latest)).toBe(picture));
    }
  }
  for (const bad of ['dragon', 'https://example.com/photo.png', undefined]) {
    expect((await ben.setPicture(bad)).status).toBe(400);
  }
  expect(pictureOf(await view(ana, code))).toBe('fox');
  for (const screen of screens) screen.close();
});

test('a room without a match closes once everyone has gone, but not for a quick refresh', async () => {
  const quick = createServer(testConfig, { games: [trio], graceMs: 100, emptyMs: 250 });
  const url = await listen(quick);
  const [ana, ben] = (await Promise.all(['ana', 'ben'].map((name) => newPlayer(url, name)))) as [
    Player,
    Player,
  ];
  const open = async () =>
    ((await (await ana.post('', { gameId: 'trio', isPublic: false })).json()) as RoomView).code;
  const status = async (code: string) => (await ana.get(`/${code}`)).status;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 500));

  const code = await open();
  (await ana.watch(code, url)).close();
  const back = await ana.watch(code, url);
  await wait();
  expect(await status(code)).toBe(200);
  back.close();
  await vi.waitFor(async () => expect(await status(code)).toBe(404));

  // A match that isn't finished keeps the room.
  const playing = await open();
  await ben.post(`/${playing}/join`);
  expect((await ana.post(`/${playing}/start`)).status).toBe(200);
  (await ana.watch(playing, url)).close();
  await wait();
  expect(await status(playing)).toBe(200);

  // Once it is over, there is nothing to come back to.
  const screen = await ana.watch(playing, url);
  expect((await ana.post(`/${playing}/end`)).status).toBe(200);
  screen.close();
  await vi.waitFor(async () => expect(await status(playing)).toBe(404));
  await quick.close();
});
