import type { Server as HttpServer } from 'node:http';
import { createAdaptorServer } from '@hono/node-server';
import { games as allGames } from '@vibey/catalog';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { Server as SocketServer } from 'socket.io';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import { creationRoutes } from './creations/routes.ts';
import { createCreationStore } from './creations/store.ts';
import { openDatabase } from './db/index.ts';
import { playerRoutes } from './players/routes.ts';
import { createLiveRooms, type LiveServer } from './rooms/live.ts';
import { Presence } from './rooms/presence.ts';
import { roomRoutes } from './rooms/routes.ts';
import { createRoomStore } from './rooms/store.ts';
import { website } from './website.ts';

/** How long players can be gone before the host role passes on or their match is paused. */
const GRACE_MS = 60_000;
/** Far more than the largest map needs. */
const LARGEST_REQUEST = 256 * 1024;

export function createServer(config: Config, { games = allGames, graceMs = GRACE_MS } = {}) {
  const db = openDatabase(config.databaseUrl);
  const auth = createAuth(config, db);
  const getUserId = async (headers: Headers) => (await auth.api.getSession({ headers }))?.user.id;

  const app = new Hono();
  const http = createAdaptorServer({ fetch: app.fetch }) as HttpServer;
  const io: LiveServer = new SocketServer(http, {
    // WebSocket only: browsers always send their origin with it, unlike the default polling.
    // CORS does not cover WebSockets, so other sites are refused here.
    transports: ['websocket'],
    allowRequest: (req, done) => done(null, req.headers.origin === config.appUrl),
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

  const presence = new Presence();
  const store = createRoomStore(db, presence, games);
  const live = createLiveRooms(io, store, presence, graceMs);

  app.use(
    '/api/*',
    bodyLimit({
      maxSize: LARGEST_REQUEST,
      onError: (c) => c.json({ message: 'That is too large.' }, 413),
    }),
  );
  app.get('/api/health', (c) => c.json({ ok: true }));
  app.get('/api/login-options', (c) =>
    c.json({ discord: Boolean(config.discord), email: Boolean(config.sendMail) }),
  );
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  app.route('/api/rooms', roomRoutes(store, live.publish, getUserId, config.appUrl));

  const showInRooms = (userId: string) => {
    for (const code of presence.roomsOf(userId)) live.publish(code);
  };
  app.route('/api/players', playerRoutes(db, showInRooms, getUserId, config.appUrl));

  const creations = createCreationStore(db, games);
  app.route('/api/creations', creationRoutes(creations, getUserId, config.appUrl));
  if (config.webFolder) app.route('/', website(config.webFolder));

  return {
    http,
    io,
    continueMatches: live.continueMatches,
    async close() {
      await io.close();
      await live.close();
      await db.$client.end();
    },
  };
}
