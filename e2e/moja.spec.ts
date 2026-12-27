import { expect, type Page, test } from '@playwright/test';
import type { Card, State } from '../games/moja/src/index.ts';
import { editMatch, press, startMatch } from './players.ts';

const hand = (page: Page) => page.getByRole('region', { name: 'Your cards' });
const inHand = (page: Page, name: string) =>
  hand(page).getByRole('listitem').getByRole('button', { name, exact: true });
const news = (page: Page, text: string) =>
  expect(page.getByRole('paragraph').filter({ hasText: text })).toBeVisible();

test('two players match cards, draw, choose a colour and finish', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'moja');
  for (const page of [first, second]) {
    await expect(hand(page).getByRole('listitem')).toHaveCount(7);
  }

  const cards: Card[] = [
    { id: 1001, color: 'teal', face: '7' },
    { id: 1002, color: 'pink', face: '3' },
    { id: 1003, color: null, face: 'wild' },
    { id: 1004, color: 'purple', face: '1' },
    { id: 1005, color: 'teal', face: '2' },
    { id: 1006, color: 'orange', face: '4' },
    { id: 1007, color: 'teal', face: '9' },
  ];
  const [teal7, pink3, wild, purple1, teal2, top, drawn] = cards as [
    Card,
    Card,
    Card,
    Card,
    Card,
    Card,
    Card,
  ];
  await editMatch<State>(link, (state) => {
    state.hands = [
      [teal7, pink3, wild],
      [purple1, teal2],
    ];
    state.discardPile = [top];
    state.color = 'orange';
    state.drawPile.push(drawn);
  });
  for (const page of [first, second]) await page.reload();

  await expect(inHand(first, 'teal 7')).toBeDisabled();
  await expect(inHand(second, 'teal 2')).toBeDisabled();
  await inHand(first, 'wild').click();
  await press(first, 'teal');
  await news(second, 'and chose teal.');
  await expect(inHand(second, 'purple 1')).toBeDisabled();

  // The drawn card matches, so it can be played or kept.
  await second.getByRole('button', { name: 'Draw a card' }).click();
  await expect(inHand(second, 'teal 9')).toBeEnabled();
  await expect(inHand(second, 'teal 2')).toBeDisabled();
  await press(second, 'Keep it');
  await news(first, 'kept the card.');

  await inHand(first, 'teal 7').click();
  await inHand(second, 'teal 2').click();
  await expect(first.getByRole('status').filter({ hasText: 'Your turn' })).toBeVisible();
  await editMatch<State>(link, (state) => {
    state.color = 'pink';
  });
  await first.reload();
  await inHand(first, 'pink 3').click();
  await expect(first.getByRole('dialog')).toContainText('You won!');
  await press(second, 'Look at the board');
  await expect(second.getByRole('status').filter({ hasText: / won$/ })).toBeVisible();
  await press(first, 'Look at the board');
  await expect(first.getByRole('list', { name: 'Cards left' })).toContainText('purple 1');
});
