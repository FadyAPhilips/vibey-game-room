import { type GetUserId, playerApp, readBody, text } from '../http.ts';
import type { PresetStore } from './store.ts';

export function presetRoutes(store: PresetStore, getUserId: GetUserId, appUrl: string) {
  const app = playerApp(getUserId, appUrl);

  app.get('/', async (c) => {
    const { game = '', option = '' } = c.req.query();
    return c.json(await store.list(c.get('userId'), game, option));
  });

  app.get('/:id', async (c) => c.json(await store.get(c.req.param('id'), c.get('userId'))));

  /** Unlike the next one, this never replaces anything. */
  app.post('/new', async (c) => {
    const { gameId, optionId, name, value } = await readBody(c);
    const userId = c.get('userId');
    return c.json(await store.create(userId, text(gameId), text(optionId), text(name), value), 201);
  });

  app.post('/', async (c) => {
    const { gameId, optionId, name, value } = await readBody(c);
    const saved = await store.save(
      c.get('userId'),
      text(gameId),
      text(optionId),
      text(name),
      value,
    );
    return c.json(saved, 201);
  });

  app.post('/:id', async (c) => {
    const { name, value } = await readBody(c);
    return c.json(await store.change(c.req.param('id'), c.get('userId'), text(name), value));
  });

  app.post('/:id/delete', async (c) => {
    await store.remove(c.get('userId'), c.req.param('id'));
    return c.json({ ok: true });
  });

  return app;
}
