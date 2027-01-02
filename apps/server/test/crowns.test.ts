import { createHash } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { testConfig } from './test-config.ts';

const crowns = { url: 'https://crowns.example', secret: 'a secret for the tests' };
const server = createServer({ ...testConfig, crowns });
let base: string;
beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

const redirect = `${crowns.url}/api/auth/callback/vibey-game-room`;
const verifier = 'a-long-random-text-only-crowns-knows';
const asked = {
  client_id: 'crowns-of-aldrion',
  redirect_uri: redirect,
  response_type: 'code',
  state: 'the state',
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
};
const authorize = (query: Record<string, string>, cookie = '') =>
  fetch(`${base}/api/crowns/authorize?${new URLSearchParams(query)}`, {
    headers: { cookie },
    redirect: 'manual',
  });
const exchange = (code: string, changed: Record<string, string> = {}) =>
  fetch(`${base}/api/crowns/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: 'crowns-of-aldrion',
      client_secret: crowns.secret,
      redirect_uri: redirect,
      code_verifier: verifier,
      code,
      ...changed,
    }),
  });
const userInfo = (token: string) =>
  fetch(`${base}/api/crowns/userinfo`, { headers: { authorization: `Bearer ${token}` } });
async function newCode(cookie: string) {
  const back = new URL((await authorize(asked, cookie)).headers.get('location') ?? '');
  expect(back.origin + back.pathname).toBe(redirect);
  expect(back.searchParams.get('state')).toBe('the state');
  return back.searchParams.get('code') ?? '';
}

test('a signed-in player continues to Crowns, which learns who they are', async () => {
  const ann = await newPlayer(base, 'Ann');
  const code = await newCode(ann.cookie);
  const { access_token: token } = await (await exchange(code)).json();
  expect(await (await userInfo(token)).json()).toEqual({
    sub: ann.id,
    name: 'Ann',
    email: expect.stringContaining('ann-'),
    email_verified: false,
  });
  // Both work once.
  expect((await exchange(code)).status).toBe(400);
  expect((await userInfo(token)).status).toBe(401);
});

test('someone who is not signed in is asked to first, and keeps what Crowns asked', async () => {
  const res = await authorize(asked);
  expect(res.headers.get('location')).toBe(`/continue-to-crowns?${new URLSearchParams(asked)}`);
});

test('nobody is ever sent to another address', async () => {
  const ann = await newPlayer(base, 'Ann');
  for (const redirect_uri of ['https://evil.example/', `${redirect}/more`, '']) {
    const res = await authorize({ ...asked, redirect_uri }, ann.cookie);
    expect(res.status).toBe(400);
    expect(res.headers.get('location')).toBeNull();
  }
  expect((await authorize({ ...asked, client_id: 'other' }, ann.cookie)).status).toBe(400);
  expect((await authorize({ ...asked, code_challenge: '' }, ann.cookie)).status).toBe(400);
});

test('a code is worth nothing without the secret and the text it was made for', async () => {
  const { cookie } = await newPlayer(base, 'Ann');
  expect((await exchange(await newCode(cookie), { client_secret: 'wrong' })).status).toBe(401);
  expect((await exchange(await newCode(cookie), { code_verifier: 'wrong' })).status).toBe(400);
  expect((await exchange('made up')).status).toBe(400);
  expect((await userInfo('made up')).status).toBe(401);
});

test('without a secret it is off', async () => {
  const off = createServer(testConfig);
  const url = await listen(off);
  expect((await fetch(`${url}/api/crowns/authorize`)).status).toBe(404);
  await off.close();
});
