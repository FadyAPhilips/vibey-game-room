import { isAnimal } from '@vibey/avatars';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { user } from '../db/schema.ts';
import { type GetUserId, playerApp, Refusal, readBody } from '../http.ts';

/** What players can change about themselves. */
export function playerRoutes(
  db: Database,
  /** Shows the change in every room the player has open. */
  onChange: (userId: string) => void,
  getUserId: GetUserId,
  appUrl: string,
) {
  const app = playerApp(getUserId, appUrl);

  app.post('/picture', async (c) => {
    const { picture } = await readBody(c);
    if (!isAnimal(picture)) throw new Refusal(400, "That picture doesn't exist.");
    const userId = c.get('userId');
    await db.update(user).set({ image: picture, updatedAt: new Date() }).where(eq(user.id, userId));
    onChange(userId);
    return c.json({ ok: true });
  });

  return app;
}
