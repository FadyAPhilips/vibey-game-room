import { flag, type GetUserId, limitEach, playerApp, readBody, text } from '../http.ts';
import type { RoomStore } from './store.ts';

const MINUTE = 60_000;

export function roomRoutes(
  store: RoomStore,
  publish: (code: string) => Promise<void>,
  getUserId: GetUserId,
  appUrl: string,
) {
  const app = playerApp(getUserId, appUrl);
  const limitNewRooms = limitEach(
    20,
    10 * MINUTE,
    "You've opened a lot of rooms. Try again in a few minutes.",
  );

  app.get('/', async (c) => c.json(await store.list(c.get('userId'), c.req.query('game'))));

  app.post('/', async (c) => {
    const body = await readBody(c);
    limitNewRooms(c.get('userId'));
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

  app.post('/:code/spectators', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.setSpectators(code, c.get('userId'), flag(body.allowed));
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

  app.post('/:code/ready', async (c) => {
    const code = c.req.param('code');
    const body = await readBody(c);
    await store.setReady(code, c.get('userId'), flag(body.ready));
    await publish(code);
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
