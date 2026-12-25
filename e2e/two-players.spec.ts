import { type Browser, expect, type Page, test } from '@playwright/test';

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

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number, mark: string) =>
  page.getByRole('button', {
    name: `Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}: ${mark}`,
  });
const status = (page: Page, text: string | RegExp) =>
  expect(page.getByRole('status').filter({ hasText: text })).toBeVisible();

/** Ana hosts, Ben follows her invite link, and she starts a match. */
async function startMatch(browser: Browser) {
  const ana = await signUp(browser, 'Ana', '/games/tic-tac-toe');
  await press(ana, 'Create a room');
  const link = await ana.getByLabel('Invite link').inputValue();
  const ben = await signUp(browser, 'Ben', link);
  await press(ben, 'Join room');
  await press(ana, 'Start match');

  // Who goes first is random.
  await expect(ana.getByText(/^You are [XO]\.$/)).toBeVisible();
  const anaIsFirst = await ana.getByText('You are X.').isVisible();
  const [x, o] = anaIsFirst ? [ana, ben] : [ben, ana];
  return { ana, ben, x, o, link };
}

/** Plays a square, and waits until both players see it. */
async function play(x: Page, o: Page, mark: 'X' | 'O', cell: number) {
  await square(mark === 'X' ? x : o, cell, 'empty').click();
  for (const page of [x, o]) await expect(square(page, cell, mark)).toBeVisible();
}

test('two players meet through an invite link and play to a win', async ({ browser }) => {
  const { ana, x, o } = await startMatch(browser);
  await status(x, 'Your turn');
  await expect(square(o, 0, 'empty')).toBeDisabled();

  await play(x, o, 'X', 0);
  await play(x, o, 'O', 3);
  await play(x, o, 'X', 1);
  await o.reload();
  await play(x, o, 'O', 4);
  await play(x, o, 'X', 2);
  await status(x, 'You won!');
  await status(o, /^(Ana|Ben) won$/);

  await press(ana, 'Play again');
  for (const page of [x, o]) await expect(square(page, 0, 'empty')).toBeVisible();
});

test('a game is paused, left, found again, resumed and ended', async ({ browser }) => {
  const { ana, ben, x, o, link } = await startMatch(browser);
  await play(x, o, 'X', 4);

  await expect(ben.getByRole('button', { name: 'Pause game' })).toBeHidden();
  await press(ana, 'Pause game');
  for (const page of [ana, ben]) await status(page, 'Game paused');
  await expect(square(o, 0, 'empty')).toBeDisabled();

  await ben.goto('/');
  await expect(ana.getByText('Waiting for Ben to come back.')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Resume game' })).toBeDisabled();
  await expect(ben.getByRole('heading', { name: 'Paused games' })).toBeVisible();
  await ben.getByRole('link', { name: 'Open' }).click();
  await expect(ben).toHaveURL(link);

  await press(ana, 'Resume game');
  await play(x, o, 'O', 0);

  await press(ana, 'Pause game');
  ben.on('dialog', (dialog) => dialog.accept());
  await press(ben, 'End game');
  for (const page of [ana, ben]) await status(page, 'Match ended early');
});
