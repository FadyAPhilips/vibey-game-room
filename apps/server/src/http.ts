import { type Context, Hono } from 'hono';

/** A refusal the player should see, with the HTTP status to send. */
export class Refusal extends Error {
  status: 400 | 403 | 404 | 409 | 429;
  constructor(status: Refusal['status'], message: string) {
    super(message);
    this.status = status;
  }
}

export type GetUserId = (headers: Headers) => Promise<string | undefined>;
type Env = { Variables: { userId: string } };

export async function readBody(c: Context): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  if (typeof body !== 'object' || body === null) throw new Refusal(400, 'Invalid request.');
  return body as Record<string, unknown>;
}

export function text(value: unknown) {
  if (typeof value !== 'string') throw new Refusal(400, 'Invalid request.');
  return value;
}

export function flag(value: unknown) {
  if (typeof value !== 'boolean') throw new Refusal(400, 'Invalid request.');
  return value;
}

/** Refuses a player who does something more than `max` times within `windowMs`. */
export function limitPerPlayer(max: number, windowMs: number, message: string) {
  const recent = new Map<string, number[]>();
  return (userId: string, now = Date.now()) => {
    for (const [id, times] of recent) {
      const kept = times.filter((time) => now - time < windowMs);
      if (kept.length > 0) recent.set(id, kept);
      else recent.delete(id);
    }
    const times = recent.get(userId) ?? [];
    if (times.length >= max) throw new Refusal(429, message);
    recent.set(userId, [...times, now]);
  };
}

/** Routes only for signed-in players. */
export function playerApp(getUserId: GetUserId, appUrl: string) {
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
    if (error instanceof Refusal) return c.json({ message: error.message }, error.status);
    console.error(error);
    return c.json({ message: 'Something went wrong. Try again.' }, 500);
  });

  return app;
}
