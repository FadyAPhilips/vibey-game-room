import type { Game, Options } from '@vibey/engine';
import type { MatchHistory, MatchView, RoomLists, RoomView } from '@vibey/protocol';
import { ticTacToe } from '@vibey/tic-tac-toe';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { openDatabase } from '../src/db/index.ts';
import { room } from '../src/db/schema.ts';
import { bonusOf, timeLeft, updateClock } from '../src/rooms/clock.ts';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { highCard } from './high-card.ts';
import { testConfig } from './test-config.ts';

/** What the last match of this game was set up with. */
let chosen: Options | undefined;
const optional: Game = {
  ...(highCard as Game),
  id: 'optional',
  options: [
    { id: 'speed', type: 'number', name: 'Speed', description: '', default: 3, min: 1, max: 5 },
    { id: 'wild', type: 'switch', name: 'Wild cards', description: '', default: false },
  ],
  // Going wild takes at least 3 players, and up to 4 instead of 2.
  playersFor: ({ wild }) => (wild ? { min: 3, max: 4 } : { min: 2, max: 2 }),
  setup(playerCount, random, options) {
    chosen = options;
    return highCard.setup(playerCount, random, options);
  },
};
/** Whoever takes too long keeps their card. */
const timed = (id: string, seconds: number): Game =>
  ({
    ...highCard,
    id,
    countdowns: ({ done }) => {
      const seat = done.indexOf(false);
      return seat < 0 ? [] : [{ id: String(seat), seconds }];
    },
    timeUp: (state, random) =>
      highCard.applyMove(state, state.done.indexOf(false), { swap: false }, random),
  }) satisfies typeof highCard as Game;
/** Everyone may act, but it is one player's turn. */
const interrupting = {
  ...highCard,
  id: 'interrupting',
  turn: ({ done }) => [done.indexOf(false)],
} satisfies typeof highCard as Game;
/** Whoever leaves keeps their card, and the last one left wins. */
const lasting = {
  ...timed('lasting', 60),
  leave: (state, seat) => ({ ...(state as object), done: doneOf(state).with(seat, true) }),
  winners: (state) => {
    const seats = doneOf(state).flatMap((isDone, seat) => (isDone ? [] : [seat]));
    return seats.length === 1 ? seats : null;
  },
} satisfies Game as Game;
const doneOf = (state: unknown) => (state as { done: boolean[] }).done;
const trio = { ...highCard, id: 'trio', maxPlayers: 3 };
const start = () =>
  createServer(testConfig, {
    games: [
      ticTacToe,
      highCard,
      trio,
      optional,
      interrupting,
      lasting,
      { ...timed('stuck', 0.05), id: 'stuck', timeUp: (state: unknown) => state },
      { ...highCard, id: 'watched', spectators: true },
      timed('quick', 0.3),
      timed('slow', 60),
    ],
  });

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
  for (const player of joined.slice(1)) await player.enter(code);
  expect((await host.post(`/${code}/start`)).status).toBe(200);
  const match = await matchOf(host, code);
  const seated = match.players.map(({ id }) => joined.find((p) => p.id === id) as Player);
  const move = (seat: number, input: unknown) =>
    (seated[seat] as Player).post(`/${code}/move`, { matchId: match.id, move: input });
  return { code, host, matchId: match.id, seated: seated as [Player, Player], move };
}

test('a game can say whose turn it is while others may act too', async () => {
  const { code, seated, move } = await startMatch('interrupting', 3);
  expect(await matchOf(seated[1], code)).toMatchObject({ active: [0, 1, 2], turn: [0] });
  await move(0, { swap: false });
  expect(await matchOf(seated[0], code)).toMatchObject({ active: [1, 2], turn: [1] });
  await move(2, { swap: false });
  await move(1, { swap: false });
  expect(await matchOf(seated[0], code)).toMatchObject({ active: [], turn: [] });

  const usual = await startMatch('high-card', 2);
  expect(await matchOf(usual.host, usual.code)).toMatchObject({ active: [0, 1], turn: [0, 1] });
});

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

  await seated.find((player) => player !== host)?.enter(code);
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
  await ben.enter(code);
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

  await cat.enter(code);
  expect((await host.post(`/${code}/start`)).status).toBe(200);
  await host.post(`/${code}/remove`, { playerId: cat.id });
  expect((await matchOf(host, code)).leftBy).not.toBeNull();
});

test('some games carry on when someone leaves, without letting them follow or act', async () => {
  const { code, host, seated, move } = await startMatch('lasting', 4);
  const [ben, cat, dan] = seated.filter((player) => player !== host) as [Player, Player, Player];
  const benScreen = await ben.watch(code);
  await ben.post(`/${code}/leave`);
  await vi.waitFor(() => expect(benScreen.removed).toBe(true));
  const carriedOn = await matchOf(host, code);
  expect(carriedOn).toMatchObject({ ended: false, leftBy: null, winners: null });
  expect(carriedOn.players).toHaveLength(4);
  expect(carriedOn.active).not.toContain(seated.indexOf(ben));
  expect(await matchOf(ben, code)).toBeUndefined();
  expect((await move(seated.indexOf(ben), { swap: false })).status).toBe(403);
  expect((await ben.post(`/${code}/join`)).status).toBe(409);

  // Leaving a paused match doesn't start the clock, and resuming waits only for the others.
  const screens = await Promise.all([host, cat].map((player) => player.watch(code)));
  await host.post(`/${code}/pause`);
  expect((await ben.post(`/${code}/end`)).status).toBe(403);
  expect((await host.post(`/${code}/resume`)).status).toBe(409);
  await host.post(`/${code}/remove`, { playerId: dan.id });
  const { timeLeft, paused } = await matchOf(host, code);
  expect(paused).toBe(true);
  await new Promise((done) => setTimeout(done, 50));
  expect((await matchOf(host, code)).timeLeft).toBe(timeLeft);
  expect((await host.post(`/${code}/resume`)).status).toBe(200);

  // The last one left wins, even if the host leaves.
  await host.post(`/${code}/leave`);
  expect(await matchOf(cat, code)).toMatchObject({
    ended: true,
    winners: [seated.indexOf(cat)],
    leftBy: null,
  });
  for (const screen of screens) screen.close();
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

test('a match from before a rules update is converted once, and goes on', async () => {
  const { code, move, seated, matchId } = await startMatch('high-card', 3);
  await move(0, { swap: false });
  const { myCard } = (await matchOf(seated[0], code)).view as { myCard: number };
  // The update counts cards from 2000 instead of 1000.
  const updated: Game = {
    ...(highCard as Game),
    version: 2,
    upgrade: (state, version) => {
      const { deck, hands, done } = state as { deck: number[]; hands: number[]; done: boolean[] };
      const add = (card: number) => card + 1000 * version;
      return { deck: deck.map(add), hands: hands.map(add), done };
    },
  };
  const second = createServer(testConfig, { games: [updated] });
  const url = `${await listen(second)}/api/rooms/${code}`;
  const send = (player: Player, path = '', body?: unknown) =>
    fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        origin: testConfig.appUrl,
        cookie: player.cookie,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const view = async () => ((await (await send(seated[0])).json()) as RoomView).match?.view;
  expect(await view()).toMatchObject({ myCard: myCard + 1000, done: [true, false, false] });
  for (const seat of [1, 2]) {
    const moved = await send(seated[seat] as Player, '/move', { matchId, move: { swap: false } });
    expect(moved.status).toBe(200);
  }
  expect(await view()).toMatchObject({ myCard: myCard + 1000, done: [true, true, true] });
  await second.close();
});

test('the host pauses, and resumes once everyone is back', async () => {
  const { code, host, seated, move } = await startMatch('tic-tac-toe', 2);
  const guest = seated.find((player) => player !== host) as Player;
  await move(0, { cell: 4 });
  const hostScreen = await host.watch(code);

  expect((await guest.post(`/${code}/pause`)).status).toBe(403);
  expect((await host.post(`/${code}/end`)).status).toBe(409);
  expect((await host.post(`/${code}/pause`)).status).toBe(200);
  await vi.waitFor(() =>
    expect(hostScreen.latest?.match).toMatchObject({ paused: true, active: [] }),
  );
  const refused = await move(1, { cell: 0 });
  expect((await refused.json()).message).toBe('This game is paused.');
  const { mine } = await (await guest.get('')).json();
  expect(mine).toMatchObject([{ code, playing: true, paused: true }]);

  expect((await host.post(`/${code}/resume`)).status).toBe(409);
  const guestScreen = await guest.watch(code);
  expect((await guest.post(`/${code}/resume`)).status).toBe(403);
  expect((await host.post(`/${code}/resume`)).status).toBe(200);
  expect((await move(1, { cell: 0 })).status).toBe(200);
  const { view, paused } = await matchOf(host, code);
  expect(paused).toBe(false);
  expect((view as { cells: unknown[] }).cells.slice(0, 5)).toEqual([1, null, null, null, 0]);
  hostScreen.close();
  guestScreen.close();
});

test('any player can end a paused game, but outsiders cannot', async () => {
  const { code, host, seated } = await startMatch('tic-tac-toe', 2);
  const guest = seated.find((player) => player !== host) as Player;
  const eve = await newPlayer(base, 'eve');
  await host.post(`/${code}/pause`);
  expect((await eve.post(`/${code}/end`)).status).toBe(403);
  expect((await guest.post(`/${code}/end`)).status).toBe(200);
  expect(await matchOf(host, code)).toMatchObject({ ended: true, paused: false, winners: null });
  expect((await host.post(`/${code}/resume`)).status).toBe(409);
  await guest.enter(code);
  expect((await host.post(`/${code}/start`)).status).toBe(200);
});

test('a match pauses by itself once everyone has gone, but not for a quick refresh', async () => {
  const quick = createServer(testConfig, { games: [ticTacToe], graceMs: 200 });
  const url = await listen(quick);
  const [ana, ben] = (await Promise.all(['ana', 'ben'].map((n) => newPlayer(url, n)))) as [
    Player,
    Player,
  ];
  const { code } = await (await ana.post('', { gameId: 'tic-tac-toe', isPublic: false })).json();
  await ben.enter(code);
  await ana.post(`/${code}/start`);
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));

  const benScreen = await ben.watch(code);
  (await ana.watch(code)).close();
  await wait();
  expect((await matchOf(ana, code)).paused).toBe(false);

  benScreen.close();
  const back = await ben.watch(code);
  await wait();
  expect((await matchOf(ana, code)).paused).toBe(false);

  back.close();
  await vi.waitFor(async () => expect((await matchOf(ana, code)).paused).toBe(true));
  await quick.close();
});

// This looks at every match in the test database, so keep tests that start matches in this file.
test('after a restart, matches nobody returns to are paused', async () => {
  const left = await startMatch('tic-tac-toe', 2);
  const back = await startMatch('tic-tac-toe', 2);
  const restarted = createServer(testConfig, { games: [ticTacToe], graceMs: 300 });
  const url = await listen(restarted);
  await restarted.continueMatches();
  const screen = await back.host.watch(back.code, url);
  await vi.waitFor(async () => expect((await matchOf(left.host, left.code)).paused).toBe(true));
  expect((await matchOf(back.host, back.code)).paused).toBe(false);
  screen.close();
  await restarted.close();
});

test('the host chooses options before a match, and everyone sees them', async () => {
  const [ana, ben] = (await Promise.all(['ana', 'ben'].map((name) => newPlayer(base, name)))) as [
    Player,
    Player,
  ];
  const created = await ana.post('', { gameId: 'optional', isPublic: false });
  const { code, options } = (await created.json()) as RoomView;
  expect(options).toEqual({ speed: 3, wild: false });
  await ben.post(`/${code}/join`);
  const screen = await ben.watch(code);
  const set = (player: Player, id: unknown, value: unknown) =>
    player.post(`/${code}/options`, { id, value });

  expect((await set(ben, 'speed', 4)).status).toBe(403);
  for (const [id, value] of [
    ['speed', 6],
    ['speed', 2.5],
    ['speed', true],
    ['wild', 1],
    ['other', true],
    [null, true],
  ]) {
    expect((await set(ana, id, value)).status).toBe(400);
  }
  // Two changes at the same moment both count.
  const both = await Promise.all([set(ana, 'speed', 5), set(ana, 'wild', true)]);
  expect(both.map((res) => res.status)).toEqual([200, 200]);
  await vi.waitFor(() => expect(screen.latest?.options).toEqual({ speed: 5, wild: true }));

  // The options decide how many can play.
  expect(screen.latest).toMatchObject({ minPlayers: 3, maxPlayers: 4 });
  expect((await ana.post(`/${code}/start`)).status).toBe(409);
  const cas = await newPlayer(base, 'cas');
  expect((await cas.post(`/${code}/join`)).status).toBe(200);
  const tooFew = await set(ana, 'wild', false);
  expect((await tooFew.json()).message).toBe('That only fits 2 players, and 3 are here.');

  for (const player of [ben, cas]) await player.post(`/${code}/ready`, { ready: true });
  expect((await ana.post(`/${code}/start`)).status).toBe(200);
  expect(chosen).toEqual({ speed: 5, wild: true });
  expect((await set(ana, 'speed', 1)).status).toBe(409);
  screen.close();
});

test('the server moves the match on when time runs out, up to the end', async () => {
  const { code, host } = await startMatch('quick', 3);
  const screen = await host.watch(code);
  await vi.waitFor(() => expect(screen.latest?.match?.active).toHaveLength(2));
  expect(screen.latest?.match?.timeLeft).toBeGreaterThan(0);
  await vi.waitFor(() => expect(screen.latest?.match?.ended).toBe(true), 3000);
  expect(screen.latest?.match).toMatchObject({ timeLeft: null, active: [] });
  screen.close();
});

test('time stops while paused, and carries on after a restart', async () => {
  const { code, host, seated, move } = await startMatch('slow', 2);
  const screens = await Promise.all(seated.map((player) => player.watch(code)));
  const left = async () => (await matchOf(host, code)).timeLeft as number;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  await wait(100);
  await host.post(`/${code}/pause`);
  const paused = await left();
  expect(paused).toBeLessThanOrEqual(59_900);
  await wait(100);
  expect(await left()).toBe(paused);
  await host.post(`/${code}/resume`);
  // Long enough that a slow computer doesn't use up the difference below.
  await wait(600);
  const resumed = await left();
  expect(resumed).toBeLessThan(paused);
  expect(resumed).toBeGreaterThan(paused - 5000);

  // The time the server was away does not count, so it is back to what it was when resumed.
  const restarted = start();
  await restarted.continueMatches();
  expect(await left()).toBeGreaterThan(resumed);
  await restarted.close();

  // The next player gets a full countdown.
  await move(0, { swap: false });
  expect(await left()).toBeGreaterThan(paused);
  for (const screen of screens) screen.close();
});

test('rooms nobody opens are cleaned up, and paused games are kept for longer', async () => {
  const db = openDatabase(testConfig.databaseUrl);
  const unusedFor = (days: number, ...codes: string[]) =>
    db
      .update(room)
      .set({ usedAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000) })
      .where(inArray(room.code, codes));
  const paused = await startMatch('tic-tac-toe', 2);
  await paused.host.post(`/${paused.code}/pause`);
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  const openRoom = async () =>
    ((await (await ana.post('', { gameId: 'trio', isPublic: false })).json()) as RoomView).code;
  const [empty, recent, reopened, open] = [
    await openRoom(),
    await openRoom(),
    await openRoom(),
    await openRoom(),
  ];
  const statusOf = async (player: Player, code: string) => (await player.get(`/${code}`)).status;

  const screen = await ana.watch(open);
  await unusedFor(0.9, recent);
  await unusedFor(1.1, empty, reopened, open);
  await unusedFor(29, paused.code);
  // Opening a room starts its time again, even after leaving.
  (await ana.watch(reopened)).close();
  await vi.waitFor(async () => {
    const [row] = await db.select().from(room).where(eq(room.code, reopened));
    expect(Date.now() - (row?.usedAt.getTime() ?? 0)).toBeLessThan(60_000);
  });
  await server.cleanUp();
  expect(await statusOf(ana, empty)).toBe(404);
  for (const code of [recent, reopened, open]) expect(await statusOf(ana, code)).toBe(200);
  expect((await matchOf(paused.host, paused.code)).paused).toBe(true);
  expect((await ben.post(`/${empty}/join`)).status).toBe(404);

  await unusedFor(31, paused.code);
  await server.cleanUp();
  expect(await statusOf(paused.host, paused.code)).toBe(404);
  const history = await paused.host.players.get(`${paused.host.id}/matches`);
  expect(((await history.json()) as MatchHistory).matches).toMatchObject([
    { id: paused.matchId, outcome: 'unfinished', leftBy: null },
  ]);
  screen.close();
  await db.$client.end();
});

test('a timed match pauses once everyone keeps missing their turn', async () => {
  // This one also stands for a game that is stuck: its time runs out and nothing changes.
  const { code, host, seated } = await startMatch('stuck', 2);
  const screens = await Promise.all(seated.map((player) => player.watch(code)));
  await vi.waitFor(() => expect(screens[0]?.latest?.match?.paused).toBe(true), 4000);
  expect(screens[0]?.latest?.match?.ended).toBe(false);
  expect((await host.post(`/${code}/resume`)).status).toBe(200);
  for (const screen of screens) screen.close();
});

test('a game can add time to a countdown that is running', () => {
  const turn = (bonus: number) => [{ id: 'turn', seconds: 60, bonus }];
  let clock = updateClock(null, turn(0), 0);
  clock = updateClock(clock, turn(20), 10_000);
  expect(timeLeft(clock, 10_000)).toBe(70_000);
  // The same bonus is not added twice, also not after waiting for something else.
  clock = updateClock(clock, [...turn(20), { id: 'choice', seconds: 30 }], 15_000);
  expect(timeLeft(clock, 20_000)).toBe(25_000);
  clock = updateClock(clock, turn(60), 20_000);
  expect(timeLeft(clock, 20_000)).toBe(105_000);
  expect(bonusOf(clock)).toBe(60);
});

test('people with the link can watch, and see only what is public', async () => {
  const { code, host, seated } = await startMatch('watched', 2);
  const [eve, fay] = (await Promise.all(['eve', 'fay'].map((name) => newPlayer(base, name)))) as [
    Player,
    Player,
  ];
  // Opening the link shows who is there, and no match yet.
  expect((await (await eve.get(`/${code}`)).json()).match).toBeUndefined();
  const player = await host.watch(code);
  const screen = await eve.spectate(code);
  expect(screen.allowed).toBe(true);
  await vi.waitFor(() => expect(screen.latest?.match).toBeDefined());
  expect(screen.latest?.match).toMatchObject({ seat: -1, view: { done: [false, false] } });
  expect(screen.latest?.match?.view).not.toHaveProperty('myCard');
  // The players know, and a player is not a spectator too.
  await vi.waitFor(() =>
    expect(player.latest?.spectators.map(({ name }) => name)).toEqual(['eve']),
  );
  expect((await host.spectate(code)).allowed).toBe(false);

  // Watching gives no say in the match, and moves are seen as they happen.
  const id = screen.latest?.match?.id;
  const move = { matchId: id, move: { swap: false } };
  expect((await eve.post(`/${code}/move`, move)).status).toBe(403);
  await seated[0]?.post(`/${code}/move`, move);
  await vi.waitFor(() => expect(screen.latest?.match?.view).toMatchObject({ done: [true, false] }));

  // Only the host decides, and turning it off sends them out.
  const allow = (who: Player, allowed: boolean) => who.post(`/${code}/spectators`, { allowed });
  expect((await allow(eve, true)).status).toBe(403);
  expect((await allow(host, false)).status).toBe(200);
  await vi.waitFor(() => expect(screen.removed).toBe(true));
  expect((await fay.spectate(code)).allowed).toBe(false);
  await allow(host, true);
  const again = await fay.spectate(code);
  expect(again.allowed).toBe(true);

  // Someone the host removes can't come back to watch.
  const guest = seated.find((one) => one !== host) as Player;
  await host.post(`/${code}/remove`, { playerId: guest.id });
  expect((await guest.spectate(code)).allowed).toBe(false);
  for (const one of [player, again]) one.close();
});

test('a game that does not support it cannot be watched', async () => {
  const { code } = await startMatch('high-card', 2);
  const eve = await newPlayer(base, 'eve');
  expect((await eve.spectate(code)).allowed).toBe(false);
});

test('people watching do not keep a match going, and only so many fit', async () => {
  const quick = createServer(testConfig, { games: [ticTacToe], graceMs: 200 });
  const url = await listen(quick);
  const everyone = await Promise.all(Array.from({ length: 13 }, (_, i) => newPlayer(url, `p${i}`)));
  const [ana, ben, ...others] = everyone as [Player, Player, ...Player[]];
  const room = await ana.post('', { gameId: 'tic-tac-toe', isPublic: true });
  const { code } = (await room.json()) as RoomView;
  await ben.enter(code);
  await ana.post(`/${code}/start`);
  const player = await ana.watch(code, url);

  const screens = await Promise.all(others.map((one) => one.spectate(code, url)));
  expect(screens.filter(({ allowed }) => allowed)).toHaveLength(10);
  const lists = (await (await (others[0] as Player).get('')).json()) as RoomLists;
  expect(lists.watchable.map((one) => one.code)).toContain(code);
  expect(lists.open.map((one) => one.code)).not.toContain(code);

  player.close();
  const inside = screens.find(({ allowed }) => allowed);
  await vi.waitFor(() => expect(inside?.latest?.match?.paused).toBe(true));
  await quick.close();
});

test('a match only starts once everyone is ready', async () => {
  const [ana, ben, eve] = (await Promise.all(
    ['ana', 'ben', 'eve'].map((name) => newPlayer(base, name)),
  )) as [Player, Player, Player];
  const { code } = (await (
    await ana.post('', { gameId: 'optional', isPublic: false })
  ).json()) as RoomView;
  await ben.post(`/${code}/join`);
  const start = async () => (await ana.post(`/${code}/start`)).status;
  const ready = async (who: Player, is: boolean) =>
    (await who.post(`/${code}/ready`, { ready: is })).status;
  const seen = async () =>
    ((await (await ana.get(`/${code}`)).json()) as RoomView).players.map((player) => player.ready);

  expect(await start()).toBe(409);
  expect(await ready(eve, true)).toBe(403);
  expect(await ready(ben, true)).toBe(200);
  expect(await seen()).toEqual([false, true]);
  await ready(ben, false);
  expect(await start()).toBe(409);

  // They agreed to the rules as they were.
  await ready(ben, true);
  await ana.post(`/${code}/options`, { id: 'speed', value: 4 });
  expect(await seen()).toEqual([false, false]);
  expect(await start()).toBe(409);

  await ready(ben, true);
  expect(await start()).toBe(200);
  // The next match needs everyone's word again.
  expect(await ready(ben, true)).toBe(409);
  expect(await seen()).toEqual([false, false]);
});
