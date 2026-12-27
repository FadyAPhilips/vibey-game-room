import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { Mail } from '../src/mail.ts';
import { weakness } from '../src/passwords.ts';
import { createServer } from '../src/server.ts';
import { cookieFrom, listen } from './helpers.ts';
import { testConfig } from './test-config.ts';

const mails: Mail[] = [];
const server = createServer({
  ...testConfig,
  sendMail: async (mail) => mails.push(mail),
  discord: { clientId: 'our-app', clientSecret: 'secret' },
});
let base: string;

beforeAll(async () => {
  base = await listen(server);
});
afterAll(() => server.close());

const post = (path: string, body: unknown) =>
  fetch(`${base}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: testConfig.appUrl },
    body: JSON.stringify(body),
  });

/** The link in the next email to someone, on the server under test. */
async function linkTo(email: string) {
  const mail = await vi.waitFor(() => {
    const index = mails.findIndex(({ to }) => to === email);
    expect(index).not.toBe(-1);
    return mails.splice(index, 1)[0] as Mail;
  });
  const link = mail.text.match(/http\S+/)?.[0] ?? '';
  return { subject: mail.subject, link: link.replace(testConfig.appUrl, base) };
}

const open = (link: string) => fetch(link, { redirect: 'manual' });

const playerNamed = (name: string) => ({
  name,
  email: `${name.toLowerCase()}@mail.example.com`,
  password: 'correct-horse-battery',
});

test('a new player gets in only after opening the link in their email', async () => {
  const wren = playerNamed('Wren');
  const signUp = await post('sign-up/email', { ...wren, callbackURL: '/rooms/ABCD' });
  expect(signUp.status).toBe(200);
  expect(cookieFrom(signUp)).toBe('');
  const { subject, link } = await linkTo(wren.email);
  expect(subject).toBe('Confirm your email');

  const early = await post('sign-in/email', wren);
  expect(early.status).toBe(403);
  expect((await early.json()).code).toBe('EMAIL_NOT_VERIFIED');
  // Trying to sign in sends another link.
  await linkTo(wren.email);

  const opened = await open(link);
  expect(opened.status).toBe(302);
  expect(opened.headers.get('location')).toBe('/rooms/ABCD');
  expect(cookieFrom(opened)).toContain('session');
  expect((await post('sign-in/email', wren)).status).toBe(200);
});

test('signing up with a used email looks the same, but its owner is told', async () => {
  const kit = playerNamed('Kit');
  await post('sign-up/email', kit);
  await linkTo(kit.email);
  const again = await post('sign-up/email', { ...kit, password: 'another-long-password' });
  expect(again.status).toBe(200);
  expect((await linkTo(kit.email)).subject).toBe('You already have an account');
  expect((await post('sign-in/email', { ...kit, password: 'another-long-password' })).status).toBe(
    401,
  );
});

test('a forgotten password can be replaced once with the link in an email', async () => {
  const lark = playerNamed('Lark');
  await post('sign-up/email', lark);
  await linkTo(lark.email);

  const request = { email: lark.email, redirectTo: '/reset-password' };
  expect((await post('request-password-reset', request)).status).toBe(200);
  const { link } = await linkTo(lark.email);
  const location = (await open(link)).headers.get('location') ?? '';
  const token = new URL(location, base).searchParams.get('token');

  const weak = await post('reset-password', { token, newPassword: 'password123456' });
  expect((await weak.json()).message).toContain('leaked');
  const newPassword = 'a-brand-new-password';
  expect((await post('reset-password', { token, newPassword })).status).toBe(200);
  expect((await post('reset-password', { token, newPassword })).status).toBe(400);

  expect((await post('sign-in/email', lark)).status).toBe(401);
  // The link also proved that the address is theirs.
  expect((await post('sign-in/email', { ...lark, password: newPassword })).status).toBe(200);
});

test('nobody learns whether an email has an account from asking for a reset', async () => {
  const res = await post('request-password-reset', { email: 'nobody@mail.example.com' });
  expect(res.status).toBe(200);
  expect(mails).toEqual([]);
});

test('one address gets only a few emails an hour', async () => {
  const pip = playerNamed('Pip');
  await post('sign-up/email', pip);
  for (let i = 0; i < 6; i++) await post('sign-in/email', pip);
  for (let i = 0; i < 5; i++) await linkTo(pip.email);
  expect(mails).toEqual([]);
});

test('weak new passwords are refused', async () => {
  const about = { name: 'Rowan', email: 'rowan.oak@example.com' };
  const check = (password: string) => weakness(password, about, testConfig.isLeaked);
  expect(await check('short-one')).toContain('at least 10');
  expect(await check('i-am-ROWAN-99')).toContain('name or email');
  expect(await check('password123456')).toContain('leaked');
  expect(await check('correct-horse-battery')).toBeUndefined();

  const res = await post('sign-up/email', { ...playerNamed('Rowan'), password: 'short-one' });
  expect(res.status).toBe(400);
  expect((await res.json()).message).toContain('at least 10');
});

test('Discord login sends players to Discord, and back to us', async () => {
  expect(await (await fetch(`${base}/api/login-options`)).json()).toEqual({
    discord: true,
    email: true,
  });
  const res = await post('sign-in/social', { provider: 'discord', callbackURL: '/' });
  const url = new URL((await res.json()).url);
  expect(url.host).toBe('discord.com');
  expect(url.searchParams.get('client_id')).toBe('our-app');
  expect(url.searchParams.get('redirect_uri')).toBe(
    `${testConfig.appUrl}/api/auth/callback/discord`,
  );
});

/** Goes through a Discord login, with stand-ins for Discord's own answers. */
async function discordLogin(profile: { id: string; email: string; verified: boolean }) {
  const real = globalThis.fetch;
  const stub = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('https://discord.com/api/oauth2/token')) {
      return Response.json({ access_token: 'token', token_type: 'Bearer', expires_in: 600 });
    }
    if (url.startsWith('https://discord.com/api/users/')) {
      return Response.json({ username: 'fox', global_name: 'Fox', avatar: null, ...profile });
    }
    return real(input, init);
  });
  try {
    const start = await post('sign-in/social', {
      provider: 'discord',
      callbackURL: '/',
      errorCallbackURL: '/',
    });
    const state = new URL((await start.json()).url).searchParams.get('state');
    const res = await fetch(`${base}/api/auth/callback/discord?code=code&state=${state}`, {
      headers: { cookie: cookieFrom(start) },
      redirect: 'manual',
    });
    const session = await fetch(`${base}/api/auth/get-session`, {
      headers: { cookie: cookieFrom(res) },
    });
    return { location: res.headers.get('location'), user: (await session.json())?.user };
  } finally {
    stub.mockRestore();
  }
}

test('Discord opens the account with the same email, once that email is confirmed', async () => {
  const finch = playerNamed('Finch');
  const profile = { id: '80351110224678912', email: finch.email, verified: true };
  await post('sign-up/email', finch);
  const { link } = await linkTo(finch.email);

  // Someone else may have made this account with their address.
  const refused = await discordLogin(profile);
  expect(refused.user).toBeUndefined();
  expect(refused.location).toBe('/?error=account_not_linked');

  await open(link);
  expect((await discordLogin(profile)).user.name).toBe('Finch');
});

test('Discord makes new accounts, but only with an email Discord has verified', async () => {
  const profile = { id: '80351110224678913', email: 'fox@mail.example.com', verified: false };
  const refused = await discordLogin(profile);
  expect(refused.user).toBeUndefined();
  expect(refused.location).toBe('/?error=email_not_found');

  const { user } = await discordLogin({ ...profile, verified: true });
  expect(user).toMatchObject({ name: 'Fox', emailVerified: true });
});
