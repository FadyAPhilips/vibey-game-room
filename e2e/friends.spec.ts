import { expect, type Page, test } from '@playwright/test';
import { openTable, press, signUp, startMatch } from './players.ts';

const friendLink = async (page: Page) => {
  await page.goto('/friends');
  return page.getByRole('textbox', { name: 'Your friend link' }).inputValue();
};

test('friends add each other by link, and one joins the other by invitation', async ({
  browser,
}) => {
  const { page: ana } = await signUp(browser, 'Ana', '/');
  const { page: ben } = await signUp(browser, 'Ben', '/');
  await ben.goto(await friendLink(ana));
  await press(ben, 'Add friend');
  await expect(ben.getByText('Ana has to accept it.')).toBeVisible();

  // It shows up by itself, without loading the page again.
  await expect(ana.getByRole('link', { name: 'Friends 1' })).toBeVisible();
  await press(ana, 'Accept Ben');
  await expect(ana.getByRole('region', { name: 'Your friends' })).toContainText('Ben');
  await expect(ben.getByText("You're friends.")).toBeVisible();

  await ana.goto('/games/tic-tac-toe');
  await press(ana, 'Create a room');
  await press(ana, 'Invite Ben');
  const invitation = ben.getByRole('region', { name: 'Invitations' });
  await expect(invitation).toContainText('Ana invited you to play Tic-tac-toe.');
  await press(ben, 'Join');
  await ben.waitForURL('**/rooms/*');
  await expect(invitation).toBeEmpty();
  await expect(ana.getByRole('heading', { name: 'Players 2/2' })).toBeVisible();
  await expect(ana.getByRole('region', { name: 'Invite friends' })).toBeHidden();
});

test('a finished match shows on both profiles after the room is closed', async ({ browser }) => {
  const { ana, ben, first, second } = await startMatch(browser, 'tic-tac-toe');
  for (const [turn, square] of [
    '1, column 1',
    '2, column 1',
    '1, column 2',
    '2, column 2',
    '1, column 3',
  ].entries()) {
    const page = turn % 2 === 0 ? first : second;
    await page.getByRole('button', { name: `Row ${square}: empty` }).click();
  }
  await expect(first.getByRole('heading', { name: 'You won!' })).toBeVisible();
  await press(ana, 'Play again');
  ana.on('dialog', (dialog) => dialog.accept());
  await press(ana, 'Close room');
  await ana.waitForURL('**/games/tic-tac-toe');

  await ana.getByRole('link', { name: 'Ana' }).click();
  const history = ana.getByRole('region', { name: 'Match history' });
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history).toContainText(first === ana ? 'Won' : 'Lost');
  await expect(ana.getByRole('region', { name: 'Tic-tac-toe stats' })).toContainText('Played1');
  await history.getByRole('link', { name: 'Ben' }).click();
  await expect(ana.getByRole('region', { name: 'You and Ben' })).toContainText('1 match together');

  await ben.goto('/friends');
  await expect(ben.getByRole('region', { name: 'Played with recently' })).toContainText('Ana');
});

test('a photo becomes the profile picture that others see', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  await press(ana, 'Change picture');
  const upload = ana.getByLabel('Upload a photo');
  await upload.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('no') });
  await expect(ana.getByRole('alert')).toContainText("can't read that picture");
  const buffer = await ana.screenshot();
  await upload.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer });
  await expect(upload).toBeHidden();

  const photo = ben.getByRole('region', { name: 'Players' }).locator('image');
  await expect(photo).toHaveCount(1);
  const address = await photo.getAttribute('href');
  const size = await ben.evaluate(async (src) => {
    const image = new Image();
    image.src = src ?? '';
    await image.decode();
    return [image.width, image.height];
  }, address);
  expect(size).toEqual([256, 256]);
});
