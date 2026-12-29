import { type GetUserId, playerApp, readBody, text } from '../http.ts';
import type { PresetStore } from './store.ts';

export function presetRoutes(store: PresetStore, getUserId: GetUserId, appUrl: string) {
  const app = playerApp(getUserId, appUrl);

  app.get('/', async (c) => {
    const { game = '', option = '' } = c.req.query();
    return c.json(await store.list(c.get('userId'), game, option));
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

  app.post('/:id/delete', async (c) => {
    await store.remove(c.get('userId'), c.req.param('id'));
    return c.json({ ok: true });
  });

  return app;
}
