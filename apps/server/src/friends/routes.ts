import { type GetUserId, limitEach, playerApp, readBody, text } from '../http.ts';
import type { FriendStore } from './store.ts';

const MINUTE = 60_000;

export function friendRoutes(
  store: FriendStore,
  /** Tells these players that their friends or invitations changed. */
  notify: (...userIds: string[]) => void,
  getUserId: GetUserId,
  appUrl: string,
) {
  const app = playerApp(getUserId, appUrl);
  const limit = limitEach(40, 10 * MINUTE, "That's a lot of requests. Try again in a few minutes.");

  app.get('/', async (c) => c.json(await store.view(c.get('userId'))));

  app.get('/link/:code', async (c) => {
    const person = await store.byLink(c.req.param('code'));
    return c.json({ ...person, relation: await store.relation(c.get('userId'), person.id) });
  });

  app.post('/link', async (c) => {
    await store.replaceLink(c.get('userId'));
    notify(c.get('userId'));
    return c.json({ ok: true });
  });

  /** With the code from their link, or their id for someone already met. */
  app.post('/request', async (c) => {
    const body = await readBody(c);
    const userId = c.get('userId');
    limit(userId);
    const hasLink = body.code !== undefined;
    const otherId = hasLink ? (await store.byLink(text(body.code))).id : text(body.playerId);
    await store.request(userId, otherId, hasLink);
    notify(userId, otherId);
    return c.json({ ok: true });
  });

  app.post('/remove', async (c) => {
    const otherId = text((await readBody(c)).playerId);
    await store.remove(c.get('userId'), otherId);
    notify(c.get('userId'), otherId);
    return c.json({ ok: true });
  });

  app.post('/invite', async (c) => {
    const body = await readBody(c);
    limit(c.get('userId'));
    await store.invite(c.get('userId'), text(body.playerId), text(body.code));
    notify(text(body.playerId));
    return c.json({ ok: true });
  });

  app.post('/dismiss', async (c) => {
    await store.dismiss(c.get('userId'), text((await readBody(c)).code));
    notify(c.get('userId'));
    return c.json({ ok: true });
  });

  return app;
}
