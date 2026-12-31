import { type GetUserId, playerApp, readBody, text } from '../http.ts';
import type { CreationStore } from './store.ts';

export function creationRoutes(store: CreationStore, getUserId: GetUserId, appUrl: string) {
  const app = playerApp(getUserId, appUrl);

  app.get('/', async (c) => c.json(await store.list(c.get('userId'), c.req.query('game') ?? '')));

  app.get('/:id', async (c) => c.json(await store.get(c.req.param('id'), c.get('userId'))));

  app.post('/', async (c) => {
    const { gameId, name, data } = await readBody(c);
    return c.json(await store.create(c.get('userId'), text(gameId), text(name), data), 201);
  });

  app.post('/played', async (c) => {
    const { matchId, name } = await readBody(c);
    return c.json(await store.copyPlayed(c.get('userId'), text(matchId), text(name)), 201);
  });

  app.post('/:id', async (c) => {
    const { name, data } = await readBody(c);
    return c.json(await store.save(c.req.param('id'), c.get('userId'), text(name), data));
  });

  app.post('/:id/delete', async (c) => {
    await store.remove(c.req.param('id'), c.get('userId'));
    return c.json({ ok: true });
  });

  return app;
}
