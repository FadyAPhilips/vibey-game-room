import { expect, type Page, test } from '@playwright/test';
import { begin, openTable, press, startMatch } from './players.ts';

const square = (page: Page, cell: number, mark: string) =>
  page.getByRole('button', {
    name: `Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}: ${mark}`,
  });
const status = (page: Page, text: string | RegExp) =>
  expect(page.getByRole('status').filter({ hasText: text })).toBeVisible();

/** Plays a square, and waits until both players see it. */
async function play(x: Page, o: Page, mark: 'X' | 'O', cell: number) {
  await square(mark === 'X' ? x : o, cell, 'empty').click();
  for (const page of [x, o]) await expect(square(page, cell, mark)).toBeVisible();
}

test('two players meet through an invite link and play to a win', async ({ browser }) => {
  const { ana, ben, first: x, second: o } = await startMatch(browser, 'tic-tac-toe');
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

  for (const page of [x, o]) await expect(page.getByRole('dialog')).toContainText('🏆');

  // One goes straight back to the setup room, and the other looks at the board first.
  await press(ana, 'Play again');
  await expect(ana.getByRole('button', { name: 'Start match' })).toBeVisible();
  await press(ben, 'Look at the board');
  await expect(square(ben, 0, 'X')).toBeVisible();
  await press(ben, 'Play again');
  await expect(ben.getByRole('button', { name: 'Ready', exact: true })).toBeVisible();
  await ben.reload();
  await expect(ben.getByRole('button', { name: 'Ready', exact: true })).toBeVisible();
  await begin([ana, ben]);
  for (const page of [x, o]) await expect(square(page, 0, 'empty')).toBeVisible();
});

test('a game is paused, left, found again, resumed and ended', async ({ browser }) => {
  const { ana, ben, first: x, second: o, link } = await startMatch(browser, 'tic-tac-toe');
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

  await press(ana, 'Play again');
  ana.on('dialog', (dialog) => dialog.accept());
  await press(ana, 'Close room');
  await expect(ana).toHaveURL(/\/games\/tic-tac-toe$/);
  await expect(ben.getByRole('heading', { name: "You're no longer in this room" })).toBeVisible();
});

test('a player changes their picture, in a room and from the menu', async ({ browser }) => {
  const { pages } = await openTable(browser, 'tic-tac-toe', ['Ana']);
  const ana = pages[0] as Page;
  const choose = async (opener: string, animal: string) => {
    const option = ana.getByRole('button', { name: animal, exact: true });
    await press(ana, opener);
    await option.click();
    // The menu closes once it's saved.
    await expect(option).toBeHidden();
    await press(ana, opener);
    await expect(option).toHaveAttribute('aria-pressed', 'true');
    await ana.keyboard.press('Escape');
    await expect(option).toBeHidden();
  };
  await choose('Change picture', 'penguin');
  await choose('Change picture', 'koala');
  await ana.goto('/');
  await ana.getByRole('link', { name: 'Ana' }).click();
  await choose('Change picture', 'frog');
});
