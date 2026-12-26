import { expect, type Page, test } from '@playwright/test';
import { press, startMatch } from './players.ts';

const spots = (page: Page, piece: string) =>
  page.getByRole('button', { name: new RegExp(`^Build ${piece} `) });

async function place(page: Page) {
  // Inland, so that everyone starts with cards.
  await page
    .getByRole('button', { name: /^Build settlement at .*,.*,/ })
    .first()
    .click();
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

/** The resources a player holds. */
async function cardsOf(page: Page) {
  const items = await page.getByRole('region', { name: 'Your cards' }).getByRole('listitem').all();
  const held = await Promise.all(items.map((item) => item.textContent()));
  return held.flatMap((text) => (text?.startsWith('0') ? [] : [text?.replace(/\d+/, '') ?? '']));
}

test('two players trade, first by accepting and then by suggesting a change', async ({
  browser,
}) => {
  const { first, second } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  await press(first, 'Roll the dice');
  await expect(first.getByRole('button', { name: 'End turn' })).toBeVisible();

  const [mine, theirs] = [await cardsOf(first), await cardsOf(second)];
  const pairs = mine.flatMap((give) => theirs.map((get) => ({ give, get })));
  const pair = pairs.find(({ give, get }) => give !== get);
  if (!pair) throw new Error('Both players hold one and the same resource.');

  async function offer(give: string, get: string) {
    await first.getByRole('button', { name: /^Trade with (Ana|Ben)$/ }).click();
    await first.getByRole('button', { name: `You give: add 1 ${give}` }).click();
    await first.getByRole('button', { name: `You get: add 1 ${get}` }).click();
    await press(first, 'Make offer');
  }
  await offer(pair.give, pair.get);
  await press(second, 'Accept');
  const done = `1 ${pair.give} for 1 ${pair.get}.`;
  for (const page of [first, second]) await expect(page.getByText(done)).toBeVisible();

  // Trade back again, this time through a suggestion.
  await offer(pair.get, pair.give);
  await press(second, 'Suggest a change');
  await press(second, 'Suggest this');
  await first.getByRole('listitem').filter({ hasText: 'suggests' }).getByRole('button').click();
  const back = `1 ${pair.get} for 1 ${pair.give}.`;
  for (const page of [first, second]) await expect(page.getByText(back)).toBeVisible();

  await offer(pair.give, pair.get);
  await press(second, 'Decline');
  await expect(first.getByText('declined')).toBeVisible();
  await press(first, 'Withdraw offer');
  await press(first, 'End turn');
});
