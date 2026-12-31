import type { Game } from '@vibey/engine';
import type { FriendsView, MatchHistory, Profile, RoomView } from '@vibey/protocol';
import { ticTacToe } from '@vibey/tic-tac-toe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { testConfig } from './test-config.ts';

/** Tic-tac-toe with points and stats: how many cells each player marked. */
const cellsOf = (state: unknown) =>
  [0, 1].map((seat) => (state as { cells: unknown[] }).cells.filter((c) => c === seat).length);
const scored = {
  ...ticTacToe,
  id: 'scored',
  stats: [
    { id: 'marks', name: 'Marks', show: 'total' },
    { id: 'most', name: 'Most marks', show: 'best' },
    { id: 'new', name: 'Not kept yet', show: 'total' },
  ],
  scores: cellsOf,
  statsFor: (state: unknown) => cellsOf(state).map((marks) => ({ marks, most: marks })),
} as unknown as Game;

const golf: Game = { ...scored, id: 'golf', lowestScoreWins: true };

/** The last one who hasn't left wins. */
const lasting: Game = {
  id: 'lasting',
  name: 'Lasting',
  description: '',
  minPlayers: 2,
  maxPlayers: 4,
  version: 1,
  setup: (count) => Array.from({ length: count }, (_, seat) => seat),
  active: (state) => state as number[],
  parseMove: () => undefined,
  applyMove: (state) => state,
  leave: (state, gone) => (state as number[]).filter((seat) => seat !== gone),
  viewFor: () => null,
  winners: (state) => ((state as number[]).length === 1 ? (state as number[]) : null),
};

const server = createServer(testConfig, { games: [ticTacToe as Game, scored, golf, lasting] });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

type Player = Awaited<ReturnType<typeof newPlayer>>;
const read = async <T>(answer: Promise<Response>) => (await (await answer).json()) as T;
const profileOf = (viewer: Player, { id }: Player) => read<Profile>(viewer.players.get(id));
const historyOf = (viewer: Player, { id }: Player, query = '') =>
  read<MatchHistory>(viewer.players.get(`${id}/matches${query}`));
const friendsOf = (player: Player) => read<FriendsView>(player.friends.get());

async function openRoom(host: Player, others: Player[], gameId = 'tic-tac-toe') {
  const { code } = await read<RoomView>(host.post('', { gameId, isPublic: false }));
  for (const player of others) expect((await player.enter(code)).status).toBe(200);
  return code;
}
async function start(host: Player, code: string) {
  expect((await host.post(`/${code}/start`)).status).toBe(200);
  const { match } = await read<RoomView>(host.get(`/${code}`));
  if (!match) throw new Error('No match.');
  return match;
}
/** The first seat wins with a row. Returns the winner and the loser. */
async function playToEnd(host: Player, other: Player, code: string) {
  await other.enter(code);
  const { id, players } = await start(host, code);
  const seated = players.map((p) => (p.id === host.id ? host : other)) as [Player, Player];
  for (const [turn, cell] of [0, 3, 1, 4, 2].entries()) {
    const player = seated[turn % 2] as Player;
    expect((await player.post(`/${code}/move`, { matchId: id, move: { cell } })).status).toBe(200);
  }
  return seated;
}
async function befriend(from: Player, to: Player) {
  const { linkCode } = await friendsOf(to);
  expect((await from.friends.post('/request', { code: linkCode })).status).toBe(200);
  expect((await to.friends.post('/request', { playerId: from.id })).status).toBe(200);
}

test('results outlast the room, and add up to stats and a head-to-head', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  const code = await openRoom(ana, [ben], 'scored');
  const [first, second] = await playToEnd(ana, ben, code);
  await playToEnd(ana, ben, code);
  expect((await ana.post(`/${code}/close`)).status).toBe(200);

  const { matches, hasMore } = await historyOf(first, first);
  expect(hasMore).toBe(false);
  expect(matches).toHaveLength(2);
  const oldest = matches[1];
  expect(oldest).toMatchObject({ gameId: 'scored', outcome: 'won', leftBy: null });
  // The winner comes first, whoever is asking.
  expect(oldest?.players).toMatchObject([
    { id: first.id, outcome: 'won', score: 3 },
    { id: second.id, outcome: 'lost', score: 2 },
  ]);
  const older = await historyOf(second, first, `?before=${matches[0]?.endedAt}`);
  expect(older.matches.map(({ id }) => id)).toEqual([oldest?.id]);

  const mine = await profileOf(ana, ana);
  const theirs = await profileOf(ana, ben);
  const wins = mine.details?.games[0]?.won ?? 0;
  expect(theirs.details?.games[0]).toMatchObject({ played: 2, won: 2 - wins, drawn: 0 });
  expect(theirs.details?.together).toEqual([
    { gameId: 'scored', played: 2, mine: wins, theirs: 2 - wins },
  ]);
  const marks = wins * 3 + (2 - wins) * 2;
  expect(mine.details?.games[0]).toMatchObject({
    score: { best: wins > 0 ? 3 : 2, average: marks / 2 },
    stats: [
      { name: 'Marks', value: marks },
      { name: 'Most marks', value: wins > 0 ? 3 : 2 },
    ],
  });
  expect(JSON.stringify(theirs)).not.toContain('@example.com');
});

test('where the lowest score wins, it is also the best one', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  const code = await openRoom(ana, [ben], 'golf');
  // Whoever starts marks 3 cells and the other 2, so they need a turn each.
  const starters = new Set<string>();
  for (let i = 0; i < 30 && starters.size < 2; i++) {
    starters.add((await playToEnd(ana, ben, code))[0].id);
  }
  expect(starters.size).toBe(2);
  expect((await profileOf(ana, ana)).details?.games[0]?.score?.best).toBe(2);
});

test('a match that ends early shows who left and counts for nobody', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  let code = await openRoom(ana, [ben]);
  await start(ana, code);
  await ben.post(`/${code}/leave`);
  // Closing a room in the middle of a match is leaving too.
  code = await openRoom(ana, [ben]);
  await start(ana, code);
  await ana.post(`/${code}/close`);

  const { matches } = await historyOf(ana, ana);
  expect(matches).toMatchObject([
    { outcome: 'unfinished', leftBy: 'ana' },
    { outcome: 'unfinished', leftBy: 'ben' },
  ]);
  expect((await profileOf(ana, ben)).details).toMatchObject({ games: [], together: [] });
});

test('only friends and people who played together see matches and stats', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  expect((await ana.players.get(ben.id)).status).toBe(404);
  expect((await ana.players.get('nobody')).status).toBe(404);
  expect((await ana.players.get(`${ben.id}/matches`)).status).toBe(403);
  // Knowing someone's id is not enough to ask them.
  expect((await ana.friends.post('/request', { playerId: ben.id })).status).toBe(403);

  await openRoom(ana, [ben]);
  expect(await profileOf(ana, ben)).toMatchObject({ name: 'ben', details: null });
  expect((await ana.friends.post('/request', { playerId: ben.id })).status).toBe(200);
  expect(await profileOf(ben, ana)).toMatchObject({ relation: 'received', details: null });
  expect((await ben.players.get(`${ana.id}/matches`)).status).toBe(403);
  await ben.friends.post('/request', { playerId: ana.id });
  expect(await profileOf(ben, ana)).toMatchObject({ relation: 'friends', details: { games: [] } });
});

test('a friend link asks, the other accepts, and a new link replaces it', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  const { linkCode } = await friendsOf(ana);
  expect((await friendsOf(ana)).linkCode).toBe(linkCode);
  expect(await read(ben.friends.get(`/link/${linkCode}`))).toMatchObject({ name: 'ana' });
  expect((await ana.friends.post('/request', { code: linkCode })).status).toBe(400);

  await ben.friends.post('/request', { code: linkCode });
  // Asking twice changes nothing, and nobody can accept their own request.
  await ben.friends.post('/request', { code: linkCode });
  expect(await friendsOf(ben)).toMatchObject({ friends: [], sent: [{ id: ana.id }] });
  expect(await friendsOf(ana)).toMatchObject({ friends: [], received: [{ id: ben.id }] });
  await ana.friends.post('/remove', { playerId: ben.id });
  expect(await friendsOf(ben)).toMatchObject({ friends: [], sent: [] });

  await ana.friends.post('/link');
  expect((await ben.friends.post('/request', { code: linkCode })).status).toBe(404);
  await befriend(ben, ana);
  for (const player of [ana, ben]) {
    expect(await friendsOf(player)).toMatchObject({ friends: [{}], sent: [], received: [] });
  }
});

test('two people who ask at the same moment become friends', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  await openRoom(ana, [ben]);
  const answers = await Promise.all([
    ana.friends.post('/request', { playerId: ben.id }),
    ben.friends.post('/request', { playerId: ana.id }),
  ]);
  expect(answers.map(({ status }) => status)).toEqual([200, 200]);
  expect((await profileOf(ana, ben)).relation).toBe('friends');
});

test('people from recent matches are suggested until they are friends', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  await playToEnd(ana, ben, await openRoom(ana, [ben]));
  expect((await friendsOf(ana)).recent).toMatchObject([{ id: ben.id, name: 'ben' }]);
  await ana.friends.post('/request', { playerId: ben.id });
  expect((await friendsOf(ana)).recent).toEqual([]);
});

test('friends can be invited to a room, and hear about it at once', async () => {
  const [ana, ben, cleo] = [
    await newPlayer(base, 'ana'),
    await newPlayer(base, 'ben'),
    await newPlayer(base, 'cleo'),
  ];
  const code = await openRoom(ana, []);
  const invite = (from: Player, to: Player) =>
    from.friends.post('/invite', { playerId: to.id, code });
  expect((await invite(ana, ben)).status).toBe(403);
  await befriend(ana, ben);
  // Any connection hears about friends, whichever page it is for.
  const elsewhere = await ben.watch(await openRoom(ben, []));
  expect((await invite(ana, ben)).status).toBe(200);
  await vi.waitFor(() => expect(elsewhere.friendChanges).toBe(1));
  elsewhere.close();
  expect((await friendsOf(ben)).invitations).toMatchObject([
    { code, gameId: 'tic-tac-toe', from: { name: 'ana' } },
  ]);
  // Only people in the room can invite others to it.
  await befriend(ben, cleo);
  expect((await invite(ben, cleo)).status).toBe(403);

  await ben.friends.post('/dismiss', { code });
  expect((await friendsOf(ben)).invitations).toEqual([]);
  await invite(ana, ben);
  await ben.post(`/${code}/join`);
  expect((await friendsOf(ben)).invitations).toEqual([]);
  expect((await invite(ana, ben)).status).toBe(409);

  await ana.post(`/${code}/remove`, { playerId: ben.id });
  expect((await invite(ana, ben)).status).toBe(409);
});

/** The start of a JPEG that says it has this size, and some more bytes. */
function jpeg(width: number, height: number, extra = 50) {
  const comment = [0xff, 0xfe, 0, 4, 1, 2];
  const size = [height >> 8, height & 255, width >> 8, width & 255];
  const start = [0xff, 0xd8, ...comment, 0xff, 0xc2, 0, 17, 8, ...size];
  return new Uint8Array([...start, ...Array(extra).fill(1)]);
}

test('a player can use a photo of their own, and only a small and real one', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  await befriend(ana, ben);
  const pictureOf = async () => (await profileOf(ben, ana)).picture;
  const load = (picture: string) => ben.players.get(picture.replace('photo:', 'photos/'));

  expect((await ana.setPhoto(jpeg(256, 256))).status).toBe(200);
  const first = await pictureOf();
  const shown = await load(first);
  expect(shown.headers.get('content-type')).toBe('image/jpeg');
  expect(new Uint8Array(await shown.arrayBuffer())).toEqual(jpeg(256, 256));
  const address = `${base}/api/players/${first.replace('photo:', 'photos/')}`;
  expect((await fetch(address)).status).toBe(401);

  const notPhotos = [
    new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    new Uint8Array(),
    new Uint8Array([0xff, 0xd8, 0xff]),
    // Tiny, but claims to be enormous.
    jpeg(65_000, 65_000),
    jpeg(256, 256, 200_000),
  ];
  for (const bad of notPhotos) expect((await ana.setPhoto(bad)).status).toBe(400);
  expect(await pictureOf()).toBe(first);

  // A new photo replaces the old one, and so does an animal.
  await ana.setPhoto(jpeg(256, 256, 60));
  const second = await pictureOf();
  expect(second).not.toBe(first);
  expect((await load(first)).status).toBe(404);
  await ana.setPicture('owl');
  expect(await pictureOf()).toBe('owl');
  expect((await load(second)).status).toBe(404);
});

test('in a game that carries on, leaving counts for the others only', async () => {
  const players = [
    await newPlayer(base, 'ana'),
    await newPlayer(base, 'ben'),
    await newPlayer(base, 'cleo'),
  ] as [Player, Player, Player];
  const [ana, ben, cleo] = players;
  let code = await openRoom(ana, [ben, cleo], 'lasting');
  await start(ana, code);
  await ben.post(`/${code}/leave`);
  // Not over yet, so there is nothing to show.
  expect((await historyOf(ben, ben)).matches).toEqual([]);
  await ana.post(`/${code}/remove`, { playerId: cleo.id });

  const { matches } = await historyOf(ben, ben);
  expect(matches).toMatchObject([{ outcome: 'left', leftBy: null }]);
  expect(matches[0]?.players[0]).toMatchObject({ id: ana.id, outcome: 'won' });
  expect((await profileOf(ana, ana)).details?.games).toMatchObject([{ played: 1, won: 1 }]);
  expect((await profileOf(ana, ben)).details).toMatchObject({ games: [], together: [] });

  // Closing the room ends it for everyone instead.
  code = await openRoom(ana, [ben, cleo], 'lasting');
  await start(ana, code);
  expect((await ana.post(`/${code}/close`)).status).toBe(200);
  for (const player of players) {
    expect((await historyOf(player, player)).matches[0]).toMatchObject({
      outcome: 'unfinished',
      leftBy: 'ana',
    });
  }
});

test('players can change their name, and others see it', async () => {
  const [ana, ben] = [await newPlayer(base, 'ana'), await newPlayer(base, 'ben')];
  const { code } = await (await ana.post('', { gameId: 'scored', isPublic: false })).json();
  await ben.post(`/${code}/join`);
  // It goes to the rooms that the player has open.
  const [watcher, open] = [await ben.watch(code), await ana.watch(code)];
  expect((await ana.setName('  Queen \n Ana ')).status).toBe(200);
  await vi.waitFor(() => expect(watcher.latest?.players[0]?.name).toBe('Queen Ana'));
  for (const one of [watcher, open]) one.close();
  for (const name of ['  ', '\u200b\u200b', 'x'.repeat(31), 5]) {
    expect((await ana.setName(name)).status).toBe(400);
  }
  expect((await ana.setName('Ana')).status).toBe(429);
  // The way around these checks is closed.
  expect((await ben.updateUser({ name: 'x'.repeat(500) })).status).toBe(404);
});
