import { expect, type Page, test } from '@playwright/test';
import { press, startMatch } from './players.ts';

const spots = (page: Page, piece: string) =>
  page.getByRole('button', { name: new RegExp(`^Build ${piece} `) });

async function place(page: Page) {
  await spots(page, 'settlement').first().click();
  await spots(page, 'road').first().click();
}

test('two players settle the island and take turns', async ({ browser }) => {
  const { first, second } = await startMatch(browser, 'sheep-for-brick');
  await expect(spots(first, 'settlement')).toHaveCount(54);
  await expect(spots(second, 'settlement')).toHaveCount(0);
  await place(first);
  await place(second);
  await place(second);
  await place(first);

  await press(first, 'Roll the dice');
  for (const page of [first, second]) {
    await expect(page.getByRole('region', { name: 'Latest roll' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '2 of 10' })).toHaveCount(2);
  }
  await press(first, 'End turn');
  await second.reload();
  await press(second, 'Roll the dice');
  await expect(second.getByRole('button', { name: 'End turn' })).toBeVisible();
});
