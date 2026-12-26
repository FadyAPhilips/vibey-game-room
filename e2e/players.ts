import { type Browser, expect, type Page } from '@playwright/test';
import { openDatabase } from '../apps/server/src/db/index.ts';
import { DATABASE_URL } from './settings.ts';

/** Opens a page as a new player, in a browser session of their own. */
async function signUp(browser: Browser, name: string, path: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  await page.getByRole('button', { name: 'Create a new account' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email').fill(`${name}-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  return page;
}

export const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

/** Ana hosts, Ben follows her invite link, and she starts a match. */
export async function startMatch(browser: Browser, gameId: string) {
  const ana = await signUp(browser, 'Ana', `/games/${gameId}`);
  await press(ana, 'Create a room');
  const link = await ana.getByLabel('Invite link').inputValue();
  const ben = await signUp(browser, 'Ben', link);
  await press(ben, 'Join room');
  await press(ana, 'Start match');

  // Who goes first is random.
  const turn = ana.getByRole('status').filter({ hasText: /^(Your turn|Waiting for Ben)$/ });
  await expect(turn).toBeVisible();
  const anaIsFirst = (await turn.textContent()) === 'Your turn';
  const [first, second] = anaIsFirst ? [ana, ben] : [ben, ana];
  return { ana, ben, first, second, link };
}

/** Sets up a position that would take a long time to reach. Reload the pages afterwards. */
export async function editMatch<State>(link: string, change: (state: State) => void) {
  const code = new URL(link).pathname.split('/').pop();
  const { $client: client } = openDatabase(DATABASE_URL);
  const current = 'FROM match WHERE room_code = $1 AND ended_at IS NULL';
  const { rows } = await client.query(`SELECT id, state ${current}`, [code]);
  if (rows.length !== 1) throw new Error(`No match in room ${code}.`);
  change(rows[0].state);
  await client.query('UPDATE match SET state = $1 WHERE id = $2', [rows[0].state, rows[0].id]);
  await client.end();
}
