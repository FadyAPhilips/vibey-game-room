import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { type Browser, expect, type Page } from '@playwright/test';
import { openDatabase } from '../apps/server/src/db/index.ts';
import { DATABASE_URL, MAIL_FOLDER } from './settings.ts';

/** Opens the link in the email that was just sent. */
export async function followEmail(page: Page, email: string) {
  const file = join(MAIL_FOLDER, email);
  let link: string | undefined;
  await expect(async () => {
    link = (await readFile(file, 'utf8')).match(/http\S+/)?.[0];
    expect(link).toBeTruthy();
  }).toPass({ intervals: [50] });
  await rm(file);
  await page.goto(link as string);
}

/** Opens a page as a new player, in a browser session of their own. */
export async function signUp(browser: Browser, name: string, path: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  await page.getByRole('button', { name: 'Create a new account' }).click();
  await page.getByLabel('Display name').fill(name);
  const email = `${name}-${crypto.randomUUID()}@example.com`.toLowerCase();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await followEmail(page, email);
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeHidden();
  return { page, email };
}

export const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

/** The first player hosts and may change the setup, and the others follow the invite link. */
export async function openTable(
  browser: Browser,
  gameId: string,
  names: string[],
  setUp?: (host: Page) => Promise<unknown>,
) {
  const pages: Page[] = [];
  let link = '';
  for (const name of names) {
    const { page } = await signUp(browser, name, link || `/games/${gameId}`);
    pages.push(page);
    await press(page, link ? 'Join room' : 'Create a room');
    // The address of the room is also its invite link.
    await page.waitForURL('**/rooms/*');
    if (!link) await setUp?.(page);
    link = page.url();
  }
  return { pages, link };
}

/** Everyone says they are ready, and then the host starts the match. */
export async function begin([host, ...others]: Page[]) {
  for (const page of others) await press(page, 'Ready');
  await press(host as Page, 'Start match');
}

/** Opens a table, and the host starts a match with the usual rules. */
export async function startTable(browser: Browser, gameId: string, names: string[]) {
  const table = await openTable(browser, gameId, names);
  await begin(table.pages);
  return table;
}

/** Ana and Ben start a match. */
export async function startMatch(browser: Browser, gameId: string) {
  const { pages, link } = await startTable(browser, gameId, ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];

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

/** Leaves this much on the turn timer. Reload a page afterwards, so the server notices. */
export async function setTimeLeft(link: string, left: number) {
  const code = new URL(link).pathname.split('/').pop();
  const { $client: client } = openDatabase(DATABASE_URL);
  const current = 'FROM match WHERE room_code = $1 AND ended_at IS NULL';
  const { rows } = await client.query(`SELECT id, clock ${current}`, [code]);
  const countdowns = rows[0].clock.countdowns.map((countdown: object) => ({ ...countdown, left }));
  const clock = { countdowns, startedAt: Date.now() };
  await client.query('UPDATE match SET clock = $1 WHERE id = $2', [clock, rows[0].id]);
  await client.end();
}
