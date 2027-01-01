import { expect, type Page, test } from '@playwright/test';
import { press, startTable } from './players.ts';

const log = (page: Page) => page.getByRole('region', { name: 'Game log' });
const PHONE = { width: 390, height: 760 };

async function say(page: Page, text: string) {
  await page.getByLabel('Message').fill(text);
  await page.getByLabel('Message').press('Enter');
}

const TABLES = [
  { id: 'moja', names: ['Ana', 'Ben', 'Cleo'], first: 'Draw a card', entry: / (drew|played) / },
  { id: 'dibs', names: ['Ana', 'Ben', 'Cleo'], first: null, entry: / drew 2 cards/ },
  { id: 'trix', names: ['Ana', 'Ben', 'Cleo', 'Dan'], first: null, entry: /The cards are dealt/ },
  {
    id: 'tic-tac-toe',
    names: ['Ana', 'Ben'],
    first: 'Row 2, column 2',
    entry: /marked the centre/,
  },
];
for (const { id, names, first, entry } of TABLES) {
  test(`${id} has a log to write in`, async ({ browser }) => {
    const { pages } = await startTable(browser, id, names);
    const [ana, ben] = pages as [Page, Page];
    await say(ana, 'Good luck!');
    for (const page of pages) await expect(log(page).getByText('Good luck!')).toBeVisible();
    if (first) {
      const button = (page: Page) => page.getByRole('button', { name: first });
      await expect(async () => {
        const free = await Promise.all(pages.map((page) => button(page).isEnabled()));
        expect(free).toContain(true);
        await button(pages[free.indexOf(true)] as Page).click();
      }).toPass();
    }
    await expect(log(ben).getByText(entry).first()).toBeVisible();
    await say(ben, 'Thanks');
    // The newest comes first in the page, and is last on the screen.
    await expect(log(ana).getByRole('listitem').first()).toContainText('Ben: Thanks');

    // On a phone it is opened from the menu, over the board and clear of the player's own cards.
    await ben.setViewportSize(PHONE);
    await ben.reload();
    await expect(log(ben)).toBeHidden();
    await say(ana, 'Hello?');
    await ben.getByRole('button', { name: 'Menu 3' }).click();
    await ben.getByRole('button', { name: 'Log 3' }).click();
    await expect(log(ben).getByText('Hello?')).toBeVisible();
    await press(ben, 'Menu');
    await press(ben, 'Log');
    await expect(log(ben)).toBeHidden();
  });
}
