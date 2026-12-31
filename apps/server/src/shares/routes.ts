import { type GetUserId, playerApp, Refusal, readBody, text } from '../http.ts';
import type { ShareStore, Thing } from './store.ts';

function readThing({ kind, id }: Record<string, unknown>): Thing {
  if (kind !== 'creation' && kind !== 'preset') throw new Refusal(400, 'Invalid request.');
  return { kind, id: text(id) };
}

export function shareRoutes(store: ShareStore, getUserId: GetUserId, appUrl: string) {
  const app = playerApp(getUserId, appUrl);

  app.post('/', async (c) =>
    c.json(await store.start(readThing(await readBody(c)), c.get('userId')), 201),
  );

  app.post('/stop', async (c) => {
    await store.stop(readThing(await readBody(c)), c.get('userId'));
    return c.json({ ok: true });
  });

  app.get('/:code', async (c) => c.json(await store.open(c.req.param('code'), c.get('userId'))));

  app.post('/:code/copy', async (c) =>
    c.json(await store.copy(c.req.param('code'), c.get('userId')), 201),
  );

  return app;
}
