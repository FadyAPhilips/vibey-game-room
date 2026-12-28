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
    { id: 1001, color: 'green', face: '6' },
    { id: 1002, color: 'red', face: '3' },
    { id: 1003, color: null, face: 'wild' },
    { id: 1004, color: 'blue', face: '1' },
    { id: 1005, color: 'green', face: '2' },
    { id: 1006, color: 'yellow', face: '4' },
    { id: 1007, color: 'green', face: '9' },
  ];
  const [green6, red3, wild, blue1, green2, top, drawn] = cards as [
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
      [green6, red3, wild],
      [blue1, green2],
    ];
    state.discardPile = [top];
    state.acting = top;
    state.color = 'yellow';
    state.drawPile.push(drawn);
  });
  for (const page of [first, second]) await page.reload();

  await expect(inHand(first, 'green 6')).toBeDisabled();
  await expect(inHand(second, 'green 2')).toBeDisabled();
  await inHand(first, 'wild').click();
  await press(first, 'green');
  await news(second, 'and chose green.');
  await expect(inHand(second, 'blue 1')).toBeDisabled();

  // The drawn card matches, so it can be played or kept.
  await second.getByRole('button', { name: 'Draw a card' }).click();
  await expect(inHand(second, 'green 9')).toBeEnabled();
  await expect(inHand(second, 'green 2')).toBeDisabled();
  await press(second, 'Keep it');
  await news(first, 'kept the card.');

  await inHand(first, 'green 6').click();
  await inHand(second, 'green 2').click();
  await expect(first.getByRole('status').filter({ hasText: 'Your turn' })).toBeVisible();
  await editMatch<State>(link, (state) => {
    state.color = 'red';
  });
  await first.reload();
  await inHand(first, 'red 3').click();
  await expect(first.getByRole('dialog')).toContainText('You won!');
  await press(second, 'Look at the board');
  await expect(second.getByRole('status').filter({ hasText: / won$/ })).toBeVisible();
  await press(first, 'Look at the board');
  await expect(first.getByRole('list', { name: 'Cards left' })).toContainText('blue 1');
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
      [id(1, 'yellow', 'draw two'), id(2, 'yellow', '7'), id(3, 'red', '1'), id(4, 'red', '2')],
      [id(5, 'green', 'draw two'), id(6, 'green', '4')],
      [id(7, 'green', '9'), id(8, 'green', '8'), id(9, 'green', '7')],
    ];
    state.discardPile = [id(10, 'yellow', '4')];
    state.acting = id(10, 'yellow', '4');
    state.color = 'yellow';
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

  await inHand(a, 'yellow draw two').click();
  await inHand(b, 'green draw two').click();
  await c.getByRole('button', { name: `Catch ${names[1]}!` }).click();
  await news(b, 'not calling: 2 cards extra.');
  await c.getByRole('button', { name: 'Take 4 cards' }).click();
  await expect(hand(c).getByRole('listitem')).toHaveCount(7);

  await editMatch<State>(link, (state) => {
    state.hands[2] = [id(7, 'green', '9'), id(11, 'yellow', '4')];
    state.discardPile.push(id(12, 'yellow', '4'));
    state.acting = id(12, 'yellow', '4');
    state.color = 'yellow';
  });
  for (const page of seats) await page.reload();
  await expect(c.getByText('You can jump in!')).toBeVisible();
  await inHand(c, 'yellow 4').click();
  await press(c, 'Moja!');
  await news(a, 'called “Moja!”');

  await inHand(a, 'yellow 7').click();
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
  await press(a, 'red');
  await news(c, 'You go next.');

  await inHand(c, 'colour roulette').click();
  await press(c, 'green');
  await a.getByRole('button', { name: 'Draw until green' }).click();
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

test('cards with an effect are explained, however someone points at them', async ({ browser }) => {
  const { first, link } = await startMatch(browser, 'moja');
  const id = (id: number, color: Card['color'], face: Card['face']): Card => ({ id, color, face });
  await editMatch<State>(link, (state) => {
    const [skip, seven] = [id(1001, 'red', 'skip'), id(1002, 'blue', '7')];
    state.hands[0] = [skip, seven, id(1003, 'green', '5'), id(1004, 'green', '6')];
    state.discardPile = [id(1005, 'red', '0')];
    state.acting = id(1005, 'red', '0');
    state.color = 'red';
  });
  await first.reload();
  const tip = first.getByRole('tooltip');

  // Even a card that can't be played now.
  await inHand(first, 'blue 7').hover();
  await expect(tip).toContainText('Swap hands with a player you choose.');
  await inHand(first, 'green 5').hover();
  await expect(tip).toBeHidden();
  await first.getByRole('region', { name: 'Table' }).getByText('red 0').locator('..').hover();
  await expect(tip).toContainText('Everyone passes their hand');
  await first.mouse.move(0, 0);
  await expect(tip).toBeHidden();

  await first.getByRole('button', { name: 'Draw a card' }).focus();
  for (let i = 0; i < 2; i++) await first.keyboard.press('Tab');
  await expect(inHand(first, 'red skip')).toBeFocused();
  await expect(tip).toContainText('The next player misses their turn.');
  await first.keyboard.press('Escape');
  await expect(tip).toBeHidden();

  // Clicking a card that can't be played does nothing.
  await inHand(first, 'blue 7').click({ force: true });
  await expect(hand(first).getByRole('listitem')).toHaveCount(4);
  await first.mouse.move(0, 0);

  // On a phone, holding a card explains it without playing it, and a tap plays it.
  const touch = await first.context().newCDPSession(first);
  const box = await inHand(first, 'red skip').boundingBox();
  const at = { x: (box?.x ?? 0) + 15, y: (box?.y ?? 0) + 40 };
  const press = async (ms: number) => {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await first.waitForTimeout(ms);
    if (ms > 400) await expect(tip).toContainText('The next player misses their turn.');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await press(700);
  await expect(hand(first).getByRole('listitem')).toHaveCount(4);
  await press(50);
  await expect(hand(first).getByRole('listitem')).toHaveCount(3);
});

test('a match to points goes on until someone reaches the limit and loses', async ({ browser }) => {
  const { pages, link } = await openTable(browser, 'moja', ['Ana', 'Ben']);
  const host = pages[0] as Page;
  await host.getByRole('combobox', { name: 'Match length' }).selectOption('100 points');
  await press(host, 'Start match');
  for (const page of pages) await expect(hand(page).getByRole('listitem')).toHaveCount(7);
  const id = (id: number, color: Card['color'], face: Card['face']): Card => ({ id, color, face });
  /** Leaves the first player with one card to play, and the other with a wild and a skip. */
  const nearEnd = () =>
    editMatch<State>(link, (state) => {
      state.hands = [[id(1001, 'red', '1')], [id(1002, null, 'wild'), id(1003, 'red', 'skip')]];
      state.discardPile = [id(1004, 'red', '5')];
      state.acting = id(1004, 'red', '5');
      state.color = 'red';
      state.turn = 0;
    });
  await nearEnd();
  for (const page of pages) await page.reload();
  await expect(hand(host).getByRole('listitem').first()).toBeVisible();
  const [first, second] = (await inHand(host, 'red 1').isVisible()) ? pages : pages.toReversed();
  if (!first || !second) throw new Error('No players.');

  await inHand(first, 'red 1').click();
  const points = (page: Page) => page.getByRole('table', { name: 'Points' });
  await expect(first.getByRole('status').filter({ hasText: 'You won round 1' })).toBeVisible();
  await expect(points(first).getByRole('row').nth(1)).toContainText('You');
  await expect(points(first).getByRole('row').nth(2)).toContainText('+70');
  await expect(points(second).getByRole('row').nth(2)).toContainText('You');
  await press(first, 'Next round');
  await expect(first.getByText(/^Waiting for (Ana|Ben)\.$/)).toBeVisible();
  await press(second, 'Next round');
  for (const page of pages) await expect(hand(page).getByRole('listitem')).toHaveCount(7);
  await expect(hand(second)).toContainText('70 points');

  await nearEnd();
  for (const page of pages) await page.reload();
  await inHand(first, 'red 1').click();
  await expect(first.getByRole('dialog')).toContainText('You won!');
  await expect(first.getByRole('dialog').getByRole('listitem').nth(1)).toContainText('140 points');
  await expect(second.getByRole('dialog')).toContainText(' won');
});
