import { type GetUserId, playerApp, Refusal, readBody } from '../http.ts';
import type { PlayerStore } from './store.ts';

export function playerRoutes(
  store: PlayerStore,
  /** Shows a new picture in every room the player has open. */
  onChange: (userId: string) => void,
  getUserId: GetUserId,
  appUrl: string,
) {
  const app = playerApp(getUserId, appUrl);

  app.post('/picture', async (c) => {
    const { picture } = await readBody(c);
    await store.setPicture(c.get('userId'), picture);
    onChange(c.get('userId'));
    return c.json({ ok: true });
  });

  app.get('/:id', async (c) => c.json(await store.profile(c.get('userId'), c.req.param('id'))));

  app.get('/:id/matches', async (c) => {
    const query = c.req.query('before');
    const before = query === undefined ? undefined : new Date(query);
    if (before && Number.isNaN(before.getTime())) throw new Refusal(400, 'Invalid request.');
    return c.json(await store.history(c.get('userId'), c.req.param('id'), before));
  });

  return app;
}
