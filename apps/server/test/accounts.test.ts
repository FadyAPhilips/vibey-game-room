import type { AddressInfo } from 'node:net';
import { io as connect } from 'socket.io-client';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer } from '../src/server.ts';
import { testConfig } from './test-config.ts';

const server = createServer(testConfig);
const player = { name: 'Robin', email: 'robin@example.com', password: 'correct-horse-battery' };
let base: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const post = (path: string, body: unknown, cookie = '') =>
  fetch(`${base}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: testConfig.appUrl, cookie },
    body: JSON.stringify(body),
  });

const cookieFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');

const sessionFor = async (cookie: string) =>
  (await fetch(`${base}/api/auth/get-session`, { headers: { cookie } })).json();

/** Resolves to "connected", or the reason the server refused. */
function trySocket(headers: Record<string, string>) {
  return new Promise<string>((resolve) => {
    const socket = connect(base, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      extraHeaders: headers,
    });
    const finish = (result: string) => {
      socket.disconnect();
      resolve(result);
    };
    socket.on('connect', () => finish('connected'));
    socket.on('connect_error', (error) => finish(error.message));
  });
}

test('a player can sign up, sign out and sign back in', async () => {
  const signUp = await post('sign-up/email', player);
  expect(signUp.status).toBe(200);
  const first = cookieFrom(signUp);
  expect((await sessionFor(first)).user.name).toBe('Robin');

  expect((await post('sign-out', {}, first)).status).toBe(200);
  expect(await sessionFor(first)).toBeNull();

  const signIn = await post('sign-in/email', player);
  expect(signIn.status).toBe(200);
  expect((await sessionFor(cookieFrom(signIn))).user.email).toBe(player.email);
});

test('a wrong password is refused', async () => {
  await post('sign-up/email', { ...player, email: 'sam@example.com' });
  const res = await post('sign-in/email', { email: 'sam@example.com', password: 'wrong-password' });
  expect(res.status).toBe(401);
});

test('live connections need a signed-in player on our own site', async () => {
  const signUp = await post('sign-up/email', { ...player, email: 'alex@example.com' });
  const cookie = cookieFrom(signUp);
  const origin = testConfig.appUrl;

  expect(await trySocket({ origin, cookie })).toBe('connected');
  expect(await trySocket({ origin })).toBe('Not signed in');
  expect(await trySocket({ origin: 'https://evil.example', cookie })).not.toBe('connected');
});
