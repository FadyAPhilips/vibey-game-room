import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { openDatabase } from '../src/db/index.ts';
import { traffic } from '../src/db/schema.ts';
import { limitEach } from '../src/http.ts';
import { createBudget, visitorOf } from '../src/limits.ts';
import { createServer } from '../src/server.ts';
import { listen, newPlayer } from './helpers.ts';
import { testConfig } from './test-config.ts';

let folder: string;
let server: ReturnType<typeof createServer>;
let base: string;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'vibey-web-'));
  await mkdir(join(folder, 'assets'));
  await writeFile(join(folder, 'index.html'), '<h1>Game room</h1>');
  await writeFile(join(folder, 'assets', 'app-1.js'), 'hello()');
  server = createServer({ ...testConfig, webFolder: folder, addressHeader: 'x-visitor' });
  base = await listen(server);
});
afterAll(async () => {
  await server.close();
  await rm(folder, { recursive: true });
});

/** Reads the whole answer, so that the connection can be used again. */
async function statusOf(url: string, headers = {}) {
  const res = await fetch(url, { headers });
  await res.arrayBuffer();
  return res.status;
}

test('refuses a visitor who asks for too much, and nobody else', async () => {
  const ask = (address: string) => statusOf(base, { 'x-visitor': address });
  // A new minute may start halfway, so this asks for more than two minutes allow.
  let refused = false;
  for (let i = 0; i < 1300 && !refused; i++) refused = (await ask('203.0.113.9')) === 429;
  expect(refused).toBe(true);
  expect(await ask('203.0.113.10')).toBe(200);
});

test('serves the web app at every page address', async () => {
  for (const path of ['/', '/rooms/ABCD']) {
    const res = await fetch(base + path);
    expect(await res.text()).toContain('Game room');
    expect(res.headers.get('cache-control')).toBe('no-cache');
  }
});

test('lets browsers keep assets, and never answers with a page in their place', async () => {
  const asset = await fetch(`${base}/assets/app-1.js`);
  expect(await asset.text()).toBe('hello()');
  expect(asset.headers.get('cache-control')).toContain('immutable');
  expect((await fetch(`${base}/assets/old.js`)).status).toBe(404);
  const api = await fetch(`${base}/api/nothing`);
  expect(api.status).toBe(404);
  expect((await api.json()).message).toBe('Not found.');
});

test('limits login attempts from one address, but not from others', async () => {
  const attempt = async (address: string) => {
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: testConfig.appUrl,
        'x-visitor': address,
      },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password' }),
    });
    return res.status;
  };
  for (let i = 0; i < 10; i++) expect(await attempt('203.0.113.1')).toBe(401);
  expect(await attempt('203.0.113.1')).toBe(429);
  expect(await attempt('203.0.113.2')).toBe(401);
});

test('limits what each person can do within a while', () => {
  const limit = limitEach(2, 1000, 'Slow down.');
  limit('a', 0);
  limit('a', 500);
  expect(() => limit('a', 900)).toThrow('Slow down.');
  limit('b', 900);
  limit('a', 1001);
});

// Last, because the server hangs up afterwards.
test('refuses very large requests', async () => {
  const res = await fetch(`${base}/api/rooms`, { method: 'POST', body: 'x'.repeat(300_000) });
  expect(res.status).toBe(413);
});

test('people in one home share a limit, and others are not affected', () => {
  expect(visitorOf('203.0.113.1')).toBe('203.0.113.1');
  const home = visitorOf('2001:db8:1:2:aaaa::1');
  expect(visitorOf('2001:DB8:1:2::9')).toBe(home);
  expect(visitorOf('2001:db8:1:3::9')).not.toBe(home);
  expect(visitorOf('2001:db8::1')).toBe('2001:db8:0:0');

  const budget = createBudget(10, 1000);
  expect(budget.spend('a', 10, 5000)).toBe(true);
  expect(budget.spend('a', 1, 5999)).toBe(false);
  expect(budget.spend('b', 1, 5999)).toBe(true);
  expect(budget.spend('a', 1, 6000)).toBe(true);
});

test('closes the site for the month once it has sent too much, also after a restart', async () => {
  const db = openDatabase(testConfig.databaseUrl);
  await db.delete(traffic);
  const limited = { ...testConfig, webFolder: folder, monthlyBytes: 200_000 };
  let small = createServer(limited);
  let url = await listen(small);
  const ana = await newPlayer(url, 'ana');
  const { code } = await (await ana.post('', { gameId: 'tic-tac-toe', isPublic: false })).json();
  const screen = await ana.watch(code, url);
  expect(screen.allowed).toBe(true);
  let sent = 0;
  while ((await statusOf(url)) === 200 && sent < 5000) sent++;
  expect(sent).toBeGreaterThan(50);
  expect(sent).toBeLessThan(5000);
  await vi.waitFor(() => expect(screen.connected()).toBe(false));
  const refused = await ana.get('');
  expect(refused.status).toBe(503);
  expect((await refused.json()).message).toContain('closed until next month');
  expect((await fetch(`${url}/api/health`)).status).toBe(200);
  await small.close();

  small = createServer(limited);
  url = await listen(small);
  await vi.waitFor(async () => expect(await statusOf(url)).toBe(503));
  await small.close();

  // What was sent in other months doesn't count.
  await db.update(traffic).set({ month: '2020-01' });
  small = createServer(limited);
  url = await listen(small);
  expect(await statusOf(url)).toBe(200);
  await small.close();
  await db.$client.end();
});
