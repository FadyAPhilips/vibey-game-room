import { type Context, Hono } from 'hono';
import { RoomError, type RoomStore } from './store.ts';

type Env = { Variables: { userId: string } };

async function readBody(c: Context): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  if (typeof body !== 'object' || body === null) throw new RoomError(400, 'Invalid request.');
  return body as Record<string, unknown>;
}

function text(value: unknown) {
  if (typeof value !== 'string') throw new RoomError(400, 'Invalid request.');
  return value;
}

function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new RoomError(400, 'Invalid request.');
  return value;
}

export function roomRoutes(
  store: RoomStore,
  publish: (code: string) => Promise<void>,
  getUserId: (headers: Headers) => Promise<string | undefined>,
  appUrl: string,
) {
  const app = new Hono<Env>();

  app.use(async (c, next) => {
    // Stops other websites from acting as a signed-in player.
    if (c.req.method !== 'GET' && c.req.header('origin') !== appUrl) {
      return c.json({ message: 'Request refused.' }, 403);
    }
    const userId = await getUserId(c.req.raw.headers);
    if (!userId) return c.json({ message: 'Please sign in again.' }, 401);
    c.set('userId', userId);
    await next();
  });

  app.onError((error, c) => {
    if (error instanceof RoomError) return c.json({ message: error.message }, error.status);
    console.error(error);
    return c.json({ message: 'Something went wrong. Try again.' }, 500);
  });

  app.get('/', async (c) => c.json(await store.list(c.get('userId'), c.req.query('game'))));

  app.post('/', async (c) => {
    const body = await readBody(c);
    const room = await store.create(c.get('userId'), text(body.gameId), flag(body.isPublic));
    return c.json(room, 201);
  });

  // Anyone with the link can see who is in the room before joining.
  app.get('/:code', async (c) => c.json(await store.get(c.req.param('code'), c.get('userId'))));

  app.post('/:code/join', async (c) => {
    const code = c.req.param('code');
    await store.join(code, c.get('userId'));
    publish(code);
    return c.json(await store.get(code, c.get('userId')));
  });

  app.post('/:code/leave', async (c) => {
    const code = c.req.param('code');
    await store.leave(code, c.get('userId'));
    publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/close', async (c) => {
    const code = c.req.param('code');
    await store.close(code, c.get('userId'));
    publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/visibility', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.setPublic(code, c.get('userId'), flag(body.isPublic));
    publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/options', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.setOption(code, c.get('userId'), text(body.id), body.value);
    await publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/remove', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.removePlayer(code, c.get('userId'), text(body.playerId));
    publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/host', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.makeHost(code, c.get('userId'), text(body.playerId));
    publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/start', async (c) => {
    const code = c.req.param('code');
    await store.startMatch(code, c.get('userId'));
    await publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/move', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.move(code, c.get('userId'), text(body.matchId), body.move);
    // Players see the result before the reply, so the board never looks playable when it isn't.
    await publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/pause', async (c) => {
    const code = c.req.param('code');
    await store.pause(code, c.get('userId'));
    await publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/resume', async (c) => {
    const code = c.req.param('code');
    await store.resume(code, c.get('userId'));
    await publish(code);
    return c.json({ ok: true });
  });

  app.post('/:code/end', async (c) => {
    const code = c.req.param('code');
    await store.endPaused(code, c.get('userId'));
    await publish(code);
    return c.json({ ok: true });
  });

  return app;
}
