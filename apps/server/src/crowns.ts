import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Database } from './db/index.ts';
import { user } from './db/schema.ts';
import type { GetUserId } from './http.ts';

/** The name Crowns of Aldrion uses for itself when it asks. */
export const CROWNS_ID = 'crowns-of-aldrion';
/** Codes and tokens are used at once, by the other site's server. */
const VALID_MS = 60_000;

const digest = (text: string) => createHash('sha256').update(text).digest();
const isSame = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Hands out random strings that each work once, for a minute. */
function createTickets<T>() {
  const tickets = new Map<string, { value: T; until: number }>();
  return {
    give(value: T) {
      const now = Date.now();
      for (const [key, { until }] of tickets) if (until <= now) tickets.delete(key);
      const key = randomBytes(32).toString('base64url');
      tickets.set(key, { value, until: now + VALID_MS });
      return key;
    },
    take(key: string) {
      const found = tickets.get(key);
      tickets.delete(key);
      return found && found.until > Date.now() ? found.value : undefined;
    },
  };
}

/**
 * "Continue with Vibey Game Room" on Crowns of Aldrion, a separate site: OAuth 2 with a code and
 * PKCE, for that one site. It only learns a player's id, name and email. See
 * docs/decisions/0025-crowns-sign-in.md.
 */
export function crownsRoutes(
  db: Database,
  crowns: { url: string; secret: string },
  getUserId: GetUserId,
) {
  const app = new Hono();
  const callback = `${crowns.url}/api/auth/callback/vibey-game-room`;
  // In memory, which is enough for one server. After a restart, people click the button again.
  const codes = createTickets<{ userId: string; challenge: string }>();
  const tokens = createTickets<string>();

  app.use(async (c, next) => {
    await next();
    c.header('cache-control', 'no-store');
  });

  // The player's browser comes here from the button.
  app.get('/authorize', async (c) => {
    const query = c.req.query();
    const challenge = query.code_challenge ?? '';
    // Never send anyone to an address that isn't exactly the one we know.
    if (query.client_id !== CROWNS_ID || query.redirect_uri !== callback) {
      return c.text('This sign-in link is not valid.', 400);
    }
    if (query.response_type !== 'code' || query.code_challenge_method !== 'S256' || !challenge) {
      return c.text('This sign-in link is not complete.', 400);
    }
    const userId = await getUserId(c.req.raw.headers);
    // This page asks them to sign in and then comes back here.
    if (!userId) return c.redirect(`/continue-to-crowns${new URL(c.req.url).search}`);
    const back = new URL(callback);
    back.searchParams.set('code', codes.give({ userId, challenge }));
    if (query.state) back.searchParams.set('state', query.state);
    return c.redirect(back.href);
  });

  // From here on, it is the Crowns server that asks.
  app.post('/token', async (c) => {
    const body = await c.req.parseBody();
    const field = (name: string) => (typeof body[name] === 'string' ? body[name] : '');
    if (field('client_id') !== CROWNS_ID || !isSame(field('client_secret'), crowns.secret)) {
      return c.json({ error: 'invalid_client' }, 401);
    }
    const code = codes.take(field('code'));
    const verified = digest(field('code_verifier')).toString('base64url');
    const isValid =
      field('grant_type') === 'authorization_code' &&
      field('redirect_uri') === callback &&
      code?.challenge === verified;
    if (!code || !isValid) return c.json({ error: 'invalid_grant' }, 400);
    return c.json({
      access_token: tokens.give(code.userId),
      token_type: 'Bearer',
      expires_in: VALID_MS / 1000,
      scope: 'openid profile email',
    });
  });

  app.get('/userinfo', async (c) => {
    const userId = tokens.take((c.req.header('authorization') ?? '').replace(/^Bearer /i, ''));
    const [found] = userId ? await db.select().from(user).where(eq(user.id, userId)) : [];
    if (!found) return c.json({ error: 'invalid_token' }, 401);
    const { id, name, email, emailVerified } = found;
    return c.json({ sub: id, name, email, email_verified: emailVerified });
  });

  return app;
}
