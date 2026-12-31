import type { Game } from '@vibey/engine';
import type { RoomView } from '@vibey/protocol';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

const watchable: Game = { ...(highCard as Game), id: 'watchable', spectators: true };
const server = createServer(testConfig, { games: [watchable] });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const signUp = (...names: string[]) =>
  Promise.all(names.map((name) => newPlayer(base, name))) as Promise<[Player, Player, Player]>;

async function startMatch(host: Player, other: Player) {
  const created = await host.post('', { gameId: 'watchable', isPublic: false });
  const { code } = (await created.json()) as RoomView;
  await other.enter(code);
  await host.post(`/${code}/start`);
  const { match } = (await (await host.get(`/${code}`)).json()) as RoomView;
  return { code, matchId: match?.id ?? '' };
}
const texts = (watcher: { chat: { text: string }[] }) => watcher.chat.map(({ text }) => text);

test('players write to everyone in the room, and people watching only read', async () => {
  const [ana, ben, cas] = await signUp('ana', 'ben', 'cas');
  const { code, matchId } = await startMatch(ana, ben);
  const [first, second] = await Promise.all([ana.watch(code), ben.watch(code)]);
  expect(await first.say({ matchId, text: '  hello \n there ', after: 3 })).toBe(null);
  await vi.waitFor(() => expect(texts(second)).toEqual(['hello there']));
  expect(second.chat[0]).toMatchObject({ matchId, playerId: ana.id, after: 3 });

  // Whoever arrives later gets what was written before.
  const watching = await cas.spectate(code);
  await vi.waitFor(() => expect(texts(watching)).toEqual(['hello there']));
  expect(await watching.say({ matchId, text: 'hi', after: 0 })).toContain('Only players');
  expect(await second.say({ matchId, text: 'hey', after: 4 })).toBe(null);
  for (const one of [first, second, watching]) {
    await vi.waitFor(() => expect(texts(one)).toEqual(['hello there', 'hey']));
  }

  // Someone who left can't write any more.
  await ben.post(`/${code}/leave`);
  await vi.waitFor(() => expect(second.removed).toBe(true));
  await vi.waitFor(() => expect(second.connected()).toBe(false));
  for (const one of [first, watching]) one.close();
});

test('messages have a limit, and stay in their own room', async () => {
  const [ana, ben] = await signUp('ana', 'ben');
  const [one, two] = [await startMatch(ana, ben), await startMatch(ana, ben)];
  const [here, there] = await Promise.all([ana.watch(one.code), ben.watch(two.code)]);
  const { matchId } = one;
  for (const message of [
    null,
    { matchId, text: '   ', after: 0 },
    { matchId, text: 'x'.repeat(201), after: 0 },
    { matchId, text: 5, after: 0 },
    { matchId, text: 'hi', after: 'now' },
    { matchId: 'x'.repeat(65), text: 'hi', after: 0 },
  ]) {
    expect(await here.say(message)).toBeTruthy();
  }
  for (let i = 0; i < 8; i++) {
    expect(await here.say({ matchId, text: `${i}`, after: 0 })).toBe(null);
  }
  expect(await here.say({ matchId, text: 'more', after: 0 })).toContain('too fast');
  await vi.waitFor(() => expect(here.chat).toHaveLength(8));
  expect(there.chat).toEqual([]);
  for (const watcher of [here, there]) watcher.close();
});
