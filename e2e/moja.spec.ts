import { expect, type Page, test } from '@playwright/test';
import type { Card, State } from '../games/moja/src/index.ts';
import { editMatch, openTable, press, setTimeLeft, startMatch, startTable } from './players.ts';

const hand = (page: Page) => page.getByRole('region', { name: 'Your cards' });
const inHand = (page: Page, name: string) =>
  hand(page).getByRole('listitem').getByRole('button', { name, exact: true });
const news = (page: Page, text: string) =>
  expect(
    page
      .getByRole('list', { name: 'Latest moves' })
      .getByRole('listitem')
      .filter({ hasText: text }),
  ).toBeVisible();

async function leave(page: Page, warning: string) {
  let message = '';
  page.once('dialog', (dialog) => {
    message = dialog.message();
    return dialog.accept();
  });
  await page.getByRole('button', { name: /^Players / }).click();
  await press(page, 'Leave room');
  await page.waitForURL('**/games/moja');
  expect(message).toContain(warning);
}

test('two players match cards, draw, choose a colour and finish', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'moja');
  for (const page of [first, second]) {
    await expect(hand(page).getByRole('listitem')).toHaveCount(7);
  }

  const cards: Card[] = [
    { id: 1001, color: 'teal', face: '6' },
    { id: 1002, color: 'pink', face: '3' },
    { id: 1003, color: null, face: 'wild' },
    { id: 1004, color: 'purple', face: '1' },
    { id: 1005, color: 'teal', face: '2' },
    { id: 1006, color: 'orange', face: '4' },
    { id: 1007, color: 'teal', face: '9' },
  ];
  const [teal6, pink3, wild, purple1, teal2, top, drawn] = cards as [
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
      [teal6, pink3, wild],
      [purple1, teal2],
    ];
    state.discardPile = [top];
    state.acting = top;
    state.color = 'orange';
    state.drawPile.push(drawn);
  });
  for (const page of [first, second]) await page.reload();

  await expect(inHand(first, 'teal 6')).toBeDisabled();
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

  await inHand(first, 'teal 6').click();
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

test('three players stack, jump in, swap hands and catch each other', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'moja', ['Ana', 'Ben', 'Cleo']);
  // The match has to have started before it can be changed.
  await expect(hand(pages[0] as Page).getByRole('listitem')).toHaveCount(7);
  const seats: Page[] = [];
  const names: string[] = [];
  const id = (n: number, color: Card['color'], face: Card['face']): Card => ({
    id: 1000 + n,
    color,
    face,
  });
  await editMatch<State>(link, (state) => {
    state.hands = [
      [id(1, 'orange', 'draw two'), id(2, 'orange', '7'), id(3, 'pink', '1'), id(4, 'pink', '2')],
      [id(5, 'teal', 'draw two'), id(6, 'teal', '4')],
      [id(7, 'teal', '9'), id(8, 'teal', '8'), id(9, 'teal', '7')],
    ];
    state.discardPile = [id(10, 'orange', '4')];
    state.acting = id(10, 'orange', '4');
    state.color = 'orange';
  });
  for (const page of pages) {
    await page.reload();
    const count = hand(page).getByRole('listitem');
    await expect(count.first()).toBeVisible();
    const seat = [4, 2, 3].indexOf(await count.count());
    seats[seat] = page;
    names[seat] = ['Ana', 'Ben', 'Cleo'][pages.indexOf(page)] as string;
  }
  const [a, b, c] = seats as [Page, Page, Page];

  await inHand(a, 'orange draw two').click();
  await inHand(b, 'teal draw two').click();
  await c.getByRole('button', { name: `Catch ${names[1]}!` }).click();
  await news(b, 'not calling: 2 cards extra.');
  await c.getByRole('button', { name: 'Take 4 cards' }).click();
  await expect(hand(c).getByRole('listitem')).toHaveCount(7);

  await editMatch<State>(link, (state) => {
    state.hands[2] = [id(7, 'teal', '9'), id(11, 'orange', '4')];
    state.discardPile.push(id(12, 'orange', '4'));
    state.acting = id(12, 'orange', '4');
    state.color = 'orange';
  });
  for (const page of seats) await page.reload();
  await expect(c.getByText('You can jump in!')).toBeVisible();
  await inHand(c, 'orange 4').click();
  await press(c, 'Moja!');
  await news(a, 'called “Moja!”');

  await inHand(a, 'orange 7').click();
  await a.getByRole('group', { name: 'Choose a player' }).getByText(`${names[2]} (1)`).click();
  await expect(hand(a).getByRole('listitem')).toHaveCount(1);
  await expect(hand(c).getByRole('listitem')).toHaveCount(2);

  // The others carry on without someone who leaves, until only one is left.
  await leave(b, 'The others carry on');
  await news(a, `${names[1]} left.`);
  await expect(a.getByRole('region', { name: 'Players' })).toContainText(`${names[1]}Left`);
  await expect(c.getByRole('status').filter({ hasText: 'Your turn' })).toBeVisible();
  await leave(a, 'This ends the match');
  await expect(c.getByRole('dialog')).toContainText('You won!');
});

test('the host adds special cards, which explain themselves when played', async ({ browser }) => {
  const { pages, link } = await openTable(browser, 'moja', ['Ana', 'Ben', 'Cleo'], async (host) => {
    await expect(host.getByRole('heading', { name: 'Special cards' })).toBeVisible();
    for (const name of ['Super skip', 'Mirror', 'Colour roulette']) {
      const option = host.getByRole('switch', { name, exact: true });
      await option.click();
      await expect(option).toBeChecked();
    }
  });
  await press(pages[0] as Page, 'Start match');
  await expect(hand(pages[0] as Page).getByRole('listitem')).toHaveCount(7);
  const special = (n: number, face: Card['face']): Card => ({ id: 2000 + n, color: null, face });
  await editMatch<State>(link, (state) => {
    if (state.specials.length !== 3) throw new Error('The special cards are not in the game.');
    state.hands = [
      [special(1, 'super skip'), special(2, 'wild'), special(3, 'wild'), special(4, 'wild')],
      [special(5, 'wild'), special(6, 'wild')],
      [special(7, 'mirror'), special(8, 'colour roulette'), special(9, 'wild')],
    ];
  });
  const seats: Page[] = [];
  const names: string[] = [];
  for (const [i, page] of pages.entries()) {
    await page.reload();
    await expect(hand(page).getByRole('listitem').first()).toBeVisible();
    const seat = [4, 2, 3].indexOf(await hand(page).getByRole('listitem').count());
    seats[seat] = page;
    names[seat] = ['Ana', 'Ben', 'Cleo'][i] as string;
  }
  const [a, , c] = seats as [Page, Page, Page];

  await inHand(a, 'super skip').click();
  await expect(hand(a).getByText('Choose who goes next.')).toBeVisible();
  await press(a, `${names[2]} (3)`);
  await press(a, 'pink');
  await news(c, 'You go next.');

  await inHand(c, 'colour roulette').click();
  await press(c, 'teal');
  await a.getByRole('button', { name: 'Draw until teal' }).click();
  await news(c, `${names[0]} took`);
});

test('someone who runs out of time draws, and the next turn gets the full time', async ({
  browser,
}) => {
  const { pages, link } = await openTable(browser, 'moja', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  await ana.getByRole('combobox', { name: 'Turn timer' }).selectOption('30 seconds');
  await press(ana, 'Start match');
  for (const page of pages) await expect(page.getByRole('timer')).toHaveText(/^0:(30|2\d)$/);

  await setTimeLeft(link, 1500);
  await ben.reload();
  for (const page of pages) {
    await news(page, 'ran out of time.');
    await expect(page.getByRole('timer')).toHaveText(/^0:(30|2\d)$/);
  }
  const counts = await Promise.all(pages.map((page) => hand(page).getByRole('listitem').count()));
  expect(Math.min(...counts)).toBe(7);
  expect(Math.max(...counts)).toBeGreaterThan(7);
});
