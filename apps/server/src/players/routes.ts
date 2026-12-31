import { type GetUserId, limitEach, playerApp, Refusal, readBody, text } from '../http.ts';
import type { PlayerStore } from './store.ts';

const MINUTE = 60_000;
/** The site makes them much smaller than this. */
const LARGEST_PHOTO = 100 * 1024;

export function playerRoutes(
  store: PlayerStore,
  /** Shows a new name or picture in every room the player has open. */
  onChange: (userId: string) => void,
  getUserId: GetUserId,
  appUrl: string,
) {
  const app = playerApp(getUserId, appUrl);
  const limitPhotos = limitEach(
    10,
    10 * MINUTE,
    "You've changed your picture a lot. Try again in a few minutes.",
  );

  const limitNames = limitEach(
    5,
    10 * MINUTE,
    "You've changed your name a lot. Try again in a few minutes.",
  );

  app.post('/name', async (c) => {
    const { name } = await readBody(c);
    const userId = c.get('userId');
    limitNames(userId);
    await store.setName(userId, text(name));
    onChange(userId);
    return c.json({ ok: true });
  });

  app.post('/picture', async (c) => {
    const { picture } = await readBody(c);
    await store.setPicture(c.get('userId'), picture);
    onChange(c.get('userId'));
    return c.json({ ok: true });
  });

  /** The body is the photo itself. */
  app.post('/photo', async (c) => {
    const userId = c.get('userId');
    // Read before refusing anything, as the connection closes on a body that is left unread.
    const data = Buffer.from(await c.req.arrayBuffer());
    limitPhotos(userId);
    if (data.length > LARGEST_PHOTO) throw new Refusal(400, 'That picture is too large.');
    await store.setPhoto(userId, data);
    onChange(userId);
    return c.json({ ok: true });
  });

  app.get('/photos/:id', async (c) => {
    const data = await store.photo(c.req.param('id'));
    return c.body(new Uint8Array(data), 200, {
      'content-type': 'image/jpeg',
      'x-content-type-options': 'nosniff',
      // A new photo gets a new address, so this one never changes.
      'cache-control': 'private, max-age=31536000, immutable',
    });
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
