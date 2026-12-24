import type { Server as HttpServer } from 'node:http';
import { createAdaptorServer } from '@hono/node-server';
import { Hono } from 'hono';
import { Server as SocketServer } from 'socket.io';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/index.ts';

export interface SocketData {
  userId: string;
  name: string;
}

export function createServer(config: Config) {
  const db = openDatabase(config.databaseUrl);
  const auth = createAuth(config, db);

  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));
  app.get('/api/login-options', (c) => c.json({ discord: Boolean(config.discord) }));
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

  const http = createAdaptorServer({ fetch: app.fetch }) as HttpServer;

  const io = new SocketServer<
    Record<string, never>,
    Record<string, never>,
    Record<string, never>,
    SocketData
  >(http, {
    // Browsers do not apply CORS to WebSockets, so other sites are refused here.
    allowRequest: (req, done) => done(null, req.headers.origin === config.appUrl),
  });
  io.use(async (socket, next) => {
    try {
      const headers = new Headers({ cookie: socket.handshake.headers.cookie ?? '' });
      const session = await auth.api.getSession({ headers });
      if (!session) return next(new Error('Not signed in'));
      socket.data = { userId: session.user.id, name: session.user.name };
      next();
    } catch (error) {
      console.error('Could not check a socket session', error);
      next(new Error('Could not check your session'));
    }
  });

  return {
    http,
    io,
    async close() {
      await io.close();
      await db.$client.end();
    },
  };
}
