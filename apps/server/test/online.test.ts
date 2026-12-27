import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { limitPerPlayer } from '../src/http.ts';
import { createServer } from '../src/server.ts';
import { listen } from './helpers.ts';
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

test('limits what one player can do within a while', () => {
  const limit = limitPerPlayer(2, 1000, 'Slow down.');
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
