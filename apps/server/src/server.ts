import type { Server as HttpServer } from 'node:http';
import type { Socket } from 'node:net';
import { createAdaptorServer } from '@hono/node-server';
import { games as allGames } from '@vibey/catalog';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { Server as SocketServer } from 'socket.io';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import { creationRoutes } from './creations/routes.ts';
import { createCreationStore } from './creations/store.ts';
import { crownsRoutes } from './crowns.ts';
import { openDatabase } from './db/index.ts';
import { friendRoutes } from './friends/routes.ts';
import { createFriendStore } from './friends/store.ts';
import { createTraffic, createVisitorLimits } from './limits.ts';
import { playerRoutes } from './players/routes.ts';
import { createPlayerStore } from './players/store.ts';
import { presetRoutes } from './presets/routes.ts';
import { createPresetStore } from './presets/store.ts';
import { createLiveRooms, type LiveServer } from './rooms/live.ts';
import { Presence } from './rooms/presence.ts';
import { roomRoutes } from './rooms/routes.ts';
import { createRoomStore } from './rooms/store.ts';
import { shareRoutes } from './shares/routes.ts';
import { createShareStore } from './shares/store.ts';
import { website } from './website.ts';

/** How long players can be gone before the host role passes on or their match is paused. */
const GRACE_MS = 60_000;
/**
 * How long a room without a match stays once everyone has gone. Phones disconnect while someone
 * sends the invite link in another app, so this leaves time for that.
 */
const EMPTY_MS = 5 * 60_000;
/** Far more than the largest map needs. */
const LARGEST_REQUEST = 256 * 1024;

/** Never the same as a room code, which has no colon. */
const playerChannel = (userId: string) => `player:${userId}`;

export function createServer(
  config: Config,
  { games = allGames, graceMs = GRACE_MS, emptyMs = EMPTY_MS } = {},
) {
  const db = openDatabase(config.databaseUrl);
  const auth = createAuth(config, db);
  const getUserId = async (headers: Headers) => (await auth.api.getSession({ headers }))?.user.id;

  const app = new Hono();
  const http = createAdaptorServer({ fetch: app.fetch }) as HttpServer;
  const visitors = createVisitorLimits(http, config.addressHeader);
  const traffic =
    config.monthlyBytes === undefined
      ? undefined
      : createTraffic(db, config.monthlyBytes, () => io.disconnectSockets(true));
  if (traffic) {
    http.on('connection', traffic.watch);
    // What is sent to the database counts too.
    db.$client.on('connect', (client) => traffic.watch(client.connection.stream as Socket));
  }
  const io: LiveServer = new SocketServer(http, {
    // WebSocket only: browsers always send their origin with it, unlike the default polling.
    // CORS does not cover WebSockets, so other sites are refused here.
    transports: ['websocket'],
    // A whole board shrinks to a fraction. Not remembering earlier messages saves memory.
    perMessageDeflate: {
      threshold: 1024,
      serverNoContextTakeover: true,
      zlibDeflateOptions: { level: 6 },
    },
    allowRequest: (req, done) =>
      done(
        null,
        req.headers.origin === config.appUrl &&
          !traffic?.isFull() &&
          visitors.allows((name) => req.headers[name]),
      ),
  });
  io.use(async (socket, next) => {
    try {
      const headers = new Headers({ cookie: socket.handshake.headers.cookie ?? '' });
      const userId = await getUserId(headers);
      if (!userId) return next(new Error('Not signed in'));
      socket.data.userId = userId;
      next();
    } catch (error) {
      console.error('Could not check a socket session', error);
      next(new Error('Could not check your session'));
    }
  });

  // Every page of the site stays connected, to hear about friends and invitations.
  io.on('connection', (socket) => socket.join(playerChannel(socket.data.userId)));

  const presence = new Presence();
  const store = createRoomStore(db, presence, games);
  const live = createLiveRooms(io, store, presence, { graceMs, emptyMs });

  // Before the limits, so our host never takes a closed site for a broken one.
  app.get('/api/health', (c) => c.json({ ok: true }));
  app.use(async (c, next) => {
    const refuse = (message: string, status: 429 | 503) =>
      c.req.path.startsWith('/api/') ? c.json({ message }, status) : c.text(message, status);
    if (traffic?.isFull()) {
      return refuse('The game room is closed until next month, to keep it free.', 503);
    }
    if (!visitors.allows((name) => c.req.header(name))) {
      return refuse("That's a lot of requests. Try again later.", 429);
    }
    await next();
  });
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: LARGEST_REQUEST,
      onError: (c) => c.json({ message: 'That is too large.' }, 413),
    }),
  );
  app.get('/api/login-options', (c) =>
    c.json({ discord: Boolean(config.discord), email: Boolean(config.sendMail) }),
  );
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  if (config.crowns) app.route('/api/crowns', crownsRoutes(db, config.crowns, getUserId));
  app.route('/api/rooms', roomRoutes(store, live.publish, getUserId, config.appUrl));

  const showInRooms = (userId: string) => {
    for (const code of presence.roomsOf(userId)) live.publish(code);
  };
  const friends = createFriendStore(db);
  const players = createPlayerStore(db, friends, games);
  const notify = (...userIds: string[]) => {
    for (const userId of userIds) io.to(playerChannel(userId)).emit('friends');
  };
  app.route('/api/players', playerRoutes(players, showInRooms, getUserId, config.appUrl));
  app.route('/api/friends', friendRoutes(friends, notify, getUserId, config.appUrl));

  const creations = createCreationStore(db, games);
  app.route('/api/creations', creationRoutes(creations, getUserId, config.appUrl));
  const presets = createPresetStore(db, games);
  app.route('/api/presets', presetRoutes(presets, getUserId, config.appUrl));
  const shares = createShareStore(db, creations, presets);
  app.route('/api/shares', shareRoutes(shares, getUserId, config.appUrl));
  if (config.webFolder) app.route('/', website(config.webFolder));

  return {
    http,
    io,
    continueMatches: live.continueMatches,
    cleanUp: live.cleanUp,
    async close() {
      await io.close();
      await live.close();
      await traffic?.close();
      await db.$client.end();
    },
  };
}
