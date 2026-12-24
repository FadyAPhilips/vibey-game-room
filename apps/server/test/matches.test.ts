import type { MatchView, RoomView } from '@vibey/protocol';
import { ticTacToe } from '@vibey/tic-tac-toe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

const trio = { ...highCard, id: 'trio', maxPlayers: 3 };
const start = () => createServer(testConfig, { games: [ticTacToe, highCard, trio] });

const server = start();
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;

async function matchOf(player: Player, code: string) {
  const { match } = (await (await player.get(`/${code}`)).json()) as RoomView;
  return match as MatchView;
}

/** Fills a room and starts a match. Players come back in seat order. */
async function startMatch(gameId: string, count: number) {
  const names = Array.from({ length: count }, (_, i) => `p${i}`);
  const joined = await Promise.all(names.map((name) => newPlayer(base, name)));
  const host = joined[0] as Player;
  const { code } = (await (await host.post('', { gameId, isPublic: true })).json()) as RoomView;
  for (const player of joined.slice(1)) await player.post(`/${code}/join`);
  expect((await host.post(`/${code}/start`)).status).toBe(200);
  const match = await matchOf(host, code);
  const seated = match.players.map(({ id }) => joined.find((p) => p.id === id) as Player);
  const move = (seat: number, input: unknown) =>
    (seated[seat] as Player).post(`/${code}/move`, { matchId: match.id, move: input });
  return { code, host, matchId: match.id, seated: seated as [Player, Player], move };
}

test('two players finish a match, see it live, and play again', async () => {
  const { code, host, matchId, seated, move } = await startMatch('tic-tac-toe', 2);
  const screens = await Promise.all(seated.map((player) => player.watch(code)));
  for (const [turn, cell] of [0, 3, 1, 4, 2].entries()) {
    expect((await move(turn % 2, { cell })).status).toBe(200);
  }
  for (const [seat, screen] of screens.entries()) {
    await vi.waitFor(() =>
      expect(screen.latest).toMatchObject({
        playing: false,
        match: { id: matchId, seat, active: [], winners: [0], leftBy: null },
      }),
    );
    screen.close();
  }

  expect((await host.post(`/${code}/start`)).status).toBe(200);
  // A late click from the finished match must not count in the new one.
  expect((await move(0, { cell: 0 })).status).toBe(409);
  const next = await matchOf(host, code);
  expect(next.id).not.toBe(matchId);
  expect(next).toMatchObject({ winners: null, view: { cells: Array(9).fill(null) } });
});

test('the server refuses moves the rules forbid', async () => {
  const { code, move, seated } = await startMatch('tic-tac-toe', 2);
  const early = await move(1, { cell: 0 });
  expect(early.status).toBe(409);
  expect((await early.json()).message).toBe("It isn't your turn.");
  expect((await move(0, { cell: 99 })).status).toBe(409);
  expect((await move(0, undefined)).status).toBe(409);

  // The same click twice at once counts once.
  const twice = await Promise.all([move(0, { cell: 4 }), move(0, { cell: 5 })]);
  expect(twice.map((res) => res.status).sort()).toEqual([200, 409]);
  const { view } = await matchOf(seated[0], code);
  expect((view as { cells: unknown[] }).cells.filter((cell) => cell !== null)).toHaveLength(1);
});

test('ten players choose at once, and nobody is sent a hidden card', async () => {
  const { code, seated, move } = await startMatch('high-card', 10);
  const screens = await Promise.all(seated.map((player) => player.watch(code)));
  await vi.waitFor(() => {
    for (const screen of screens) expect(screen.latest?.match).toBeDefined();
  });
  const cards = screens.map(
    (s) => (s.latest?.match?.view as { myCard: number } | undefined)?.myCard,
  );
  expect(new Set(cards).size).toBe(10);
  for (const [seat, player] of seated.entries()) {
    const sent = JSON.stringify([
      screens[seat]?.latest,
      await (await player.get(`/${code}`)).json(),
    ]);
    // Card values start at 1000, so they cannot be confused with anything else in the view.
    const seen = new Set(sent.match(/(?<=[:,[])10[0-5]\d(?=[,}\]])/g)?.map(Number));
    expect([...seen]).toEqual([cards[seat]]);
  }

  const results = await Promise.all(seated.map((_, seat) => move(seat, { swap: seat % 2 === 0 })));
  expect(results.map((res) => res.status)).toEqual(Array(10).fill(200));
  const { view, winners } = await matchOf(seated[0], code);
  const { allCards } = view as { allCards: number[] };
  expect(new Set(allCards).size).toBe(10);
  expect(winners).toEqual([allCards.indexOf(Math.max(...allCards))]);
  for (const screen of screens) screen.close();
});

test('only the host can start, with enough players, one match at a time', async () => {
  const [ana, ben] = (await Promise.all(['ana', 'ben'].map((n) => newPlayer(base, n)))) as [
    Player,
    Player,
  ];
  const { code } = await (await ana.post('', { gameId: 'trio', isPublic: false })).json();
  expect((await ana.post(`/${code}/start`)).status).toBe(409);
  await ben.post(`/${code}/join`);
  expect((await ben.post(`/${code}/start`)).status).toBe(403);
  const both = await Promise.all([ana.post(`/${code}/start`), ana.post(`/${code}/start`)]);
  expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
});

test('outsiders cannot join, see or play a match in progress', async () => {
  const { code, matchId, seated } = await startMatch('trio', 2);
  const screen = await seated[0].watch(code);
  const eve = await newPlayer(base, 'eve');
  expect((await eve.post(`/${code}/join`)).status).toBe(409);
  const move = await eve.post(`/${code}/move`, { matchId, move: { swap: true } });
  expect(move.status).toBe(403);
  const seen = (await (await eve.get(`/${code}`)).json()) as RoomView;
  expect(seen.playing).toBe(true);
  expect(seen.match).toBeUndefined();
  const { open } = await (await eve.get('')).json();
  expect(open.map((room: RoomView) => room.code)).not.toContain(code);
  screen.close();
});

test('leaving or being removed ends the match, and the rest can start another', async () => {
  const { code, host, seated, move } = await startMatch('trio', 3);
  const [ben, cat] = seated.filter((player) => player !== host) as [Player, Player];
  await ben.post(`/${code}/leave`);
  const ended = await matchOf(host, code);
  const benSeat = seated.indexOf(ben);
  expect(ended).toMatchObject({
    active: [],
    winners: null,
    leftBy: ended.players[benSeat]?.name,
  });
  expect((await move(seated.indexOf(cat), { swap: false })).status).toBe(409);

  expect((await host.post(`/${code}/start`)).status).toBe(200);
  await host.post(`/${code}/remove`, { playerId: cat.id });
  expect((await matchOf(host, code)).leftBy).not.toBeNull();
});

test('a match continues after a server restart', async () => {
  const { code, matchId, move, seated } = await startMatch('tic-tac-toe', 2);
  await move(0, { cell: 4 });
  // A second server on the same database, with nothing in memory, as after a restart.
  const second = start();
  const url = await listen(second);
  const res = await fetch(`${url}/api/rooms/${code}/move`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: testConfig.appUrl,
      cookie: seated[1].cookie,
    },
    body: JSON.stringify({ matchId, move: { cell: 0 } }),
  });
  expect(res.status).toBe(200);
  await second.close();
  const { view, active } = await matchOf(seated[0], code);
  expect((view as { cells: unknown[] }).cells).toEqual([
    1,
    null,
    null,
    null,
    0,
    ...Array(4).fill(null),
  ]);
  expect(active).toEqual([0]);
});
