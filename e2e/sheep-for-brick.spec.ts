import { expect, type Locator, type Page, test } from '@playwright/test';
import type { State } from '../games/sheep-for-brick/src/index.ts';
import { layOut } from '../games/sheep-for-brick/src/map.ts';
import {
  begin,
  editMatch,
  openTable,
  press,
  setTimeLeft,
  signUp,
  startMatch,
  startTable,
} from './players.ts';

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

const points = (page: Page, shown: string) =>
  page.getByTitle('Victory points').filter({ hasText: shown });
const openCard = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Your development cards' })
    .getByRole('button', { name })
    .click();
async function playCard(page: Page, name: string) {
  await openCard(page, name);
  await press(page, 'Play');
}
interface Seat {
  name: string;
  page: Page;
}
const canEnd = (page: Page) => page.getByRole('button', { name: 'End turn' });
const robberSpots = (page: Page) => page.getByRole('button', { name: /^Move the robber to / });
const discarding = (page: Page) => page.getByRole('region', { name: 'Discard' });

async function discardHalf(page: Page) {
  const submit = discarding(page).getByRole('button', { name: /^Discard \d+ cards$/ });
  const add = discarding(page).getByRole('button', { name: /add 1/, disabled: false });
  while (await submit.isDisabled()) await add.first().click();
  await submit.click();
  await expect(discarding(page)).toBeHidden();
}

/** Rolls, and does whatever a 7 asks for. Returns what happened. */
async function roll(page: Page, other: Page) {
  await press(page, 'Roll the dice');
  const result = page.getByRole('region', { name: 'Latest roll' });
  // The buttons hide while the move is being sent, so wait for what comes after the roll.
  await expect(
    canEnd(page)
      .or(robberSpots(page).first())
      .or(page.getByRole('status').filter({ hasText: /Waiting for|You can act now/ }))
      .or(discarding(page))
      .first(),
  ).toBeVisible();
  const isSeven = (await result.textContent())?.includes('Rolled 7') ?? false;
  let discards = 0;
  if (isSeven) {
    await expect(other.getByRole('region', { name: 'Latest roll' })).toContainText('Rolled 7');
    for (const player of [page, other]) {
      if (!(await discarding(player).isVisible())) continue;
      await discardHalf(player);
      discards++;
    }
    await expect(robberSpots(page)).toHaveCount(18);
    await robberSpots(page).first().click();
  }
  await expect(canEnd(page)).toBeVisible();
  return { isSeven, discards };
}

test('two players settle the island and take turns', async ({ browser }) => {
  const { first, second } = await startMatch(browser, 'sheep-for-brick');
  await expect(spots(first, 'settlement')).toHaveCount(54);
  await expect(spots(second, 'settlement')).toHaveCount(0);
  await place(first);
  await place(second);
  await place(second);
  await place(first);

  await roll(first, second);
  for (const page of [first, second]) {
    await expect(page.getByRole('region', { name: 'Latest roll' })).toBeVisible();
    await expect(points(page, '2/10')).toHaveCount(2);
  }
  await press(first, 'End turn');
  await second.reload();
  await roll(second, first);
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
  await roll(first, second);

  const [mine, theirs] = [await cardsOf(first), await cardsOf(second)];
  const pairs = mine.flatMap((give) => theirs.map((get) => ({ give, get })));
  const pair = pairs.find(({ give, get }) => give !== get);
  if (!pair) throw new Error('Both players hold one and the same resource.');

  async function offer(give: string, get: string) {
    await press(first, `Give 1 ${give}`);
    await press(first, `Get 1 more ${get}`);
    await press(first, 'Offer to players');
  }
  await offer(pair.give, pair.get);
  await press(second, 'Accept');
  const done = `1 ${pair.give} for 1 ${pair.get}.`;
  for (const page of [first, second]) await expect(page.getByText(done)).toBeVisible();

  // Trade back again, this time through a suggestion.
  await offer(pair.get, pair.give);
  await press(second, 'Change');
  await press(second, 'Suggest');
  await first.getByRole('button', { name: /^Trade with (Ana|Ben): / }).click();
  const back = `1 ${pair.get} for 1 ${pair.give}.`;
  for (const page of [first, second]) await expect(page.getByText(back)).toBeVisible();

  await offer(pair.give, pair.get);
  await press(second, 'Decline');
  await expect(first.getByTitle(/: declined$/)).toBeVisible();
  // They can still change their mind.
  await press(second, 'Decline');
  await expect(first.getByTitle(/: no answer yet$/)).toBeVisible();
  await press(first, 'Withdraw offer');
  await press(first, 'End turn');
});

test('a 7 makes players discard and moves the robber', async ({ browser }) => {
  const { first, second } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  // Skips the rolling dice, as this can take many turns.
  for (const page of [first, second]) await page.emulateMedia({ reducedMotion: 'reduce' });
  // Nobody builds, so hands grow until a 7 makes someone discard.
  let discards = 0;
  for (let turn = 0; discards === 0 && turn < 150; turn++) {
    const [page, other] = turn % 2 === 0 ? [first, second] : [second, first];
    ({ discards } = await roll(page, other));
    await press(page, 'End turn');
    await expect(other.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
  }
  expect(discards).toBeGreaterThan(0);
});

test('development cards are bought, played and win the game', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  // Wait until the last road is saved, so it can't overwrite the new position.
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
  await editMatch<State>(link, (state) => {
    const { cards } = state;
    if (!cards) throw new Error('No development cards.');
    cards.held[0] = (['knight', 'knight', 'roads', 'plenty', 'monopoly'] as const).map((card) => ({
      card,
      isNew: false,
    }));
    cards.deck.push('point');
    state.knights = [2, 0];
    state.hands = [
      { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 },
      { wood: 3, brick: 0, sheep: 0, wheat: 0, ore: 0 },
    ];
    // Settlements, largest army and the hidden point.
    state.target = 5;
    state.phase = { name: 'building' };
  });
  /** A new turn for the first player, without rolling. */
  const nextTurn = async () => {
    await editMatch<State>(link, (state) => {
      state.played = false;
    });
    await Promise.all([first.reload(), second.reload()]);
  };
  await nextTurn();

  await playCard(first, 'Road building');
  for (let i = 0; i < 2; i++) {
    await expect(first.getByText(i === 0 ? 'Place 2 free roads.' : 'Place 1 more')).toBeVisible();
    await spots(first, 'road').first().click();
  }
  await expect(canEnd(first)).toBeVisible();
  await expect(second.getByText('played road building.')).toBeVisible();
  await openCard(first, 'Knight');
  await expect(first.getByText('You already played a card this turn.')).toBeVisible();

  await nextTurn();
  await openCard(first, 'Monopoly');
  await press(first, 'Take all wood');
  await expect(second.getByText('played monopoly and got 3 wood.')).toBeVisible();

  await nextTurn();
  await openCard(first, 'Year of plenty');
  for (let i = 0; i < 2; i++) await first.getByRole('button', { name: /^Take: add 1 ore/ }).click();
  await press(first, 'Take these');
  await expect(second.getByText('played year of plenty and got 2 ore.')).toBeVisible();

  await first.getByRole('button', { name: /^Development card/ }).click();
  await expect(points(first, '3(2)/5')).toBeVisible();
  // The second player can't tell that the new card is a point.
  await expect(points(second, '2/5')).toHaveCount(2);

  await nextTurn();
  await playCard(first, 'Knight');
  await expect(first.getByRole('status').filter({ hasText: 'You won!' })).toBeVisible();
  await expect(points(second, '5/5')).toBeVisible();
});

test('with four players, everyone answers an offer and one of them is chosen', async ({
  browser,
}) => {
  const names = ['Ana', 'Ben', 'Cleo', 'Dan'];
  const { pages, link } = await startTable(browser, 'sheep-for-brick', names);
  await expect(pages[3]?.getByRole('status') as Locator).toBeVisible();
  await editMatch<State>(link, (state) => {
    state.phase = { name: 'building' };
    state.hands = [0, 1, 2, 3].map((seat) => ({
      wood: 2,
      brick: seat === 3 ? 0 : 2,
      sheep: 2,
      wheat: 0,
      ore: 0,
    }));
  });
  await Promise.all(pages.map((page) => page.reload()));

  // Each page lists the players from its own, in turn order.
  const statuses = await Promise.all(
    pages.map((page) =>
      page
        .getByRole('status')
        .filter({ hasText: /turn|Waiting/ })
        .textContent(),
    ),
  );
  const start = statuses.indexOf('Your turn');
  const turn = pages[start] as Page;
  const listed = await turn
    .getByRole('list', { name: 'Players' })
    .locator('strong')
    .allTextContents();
  expect(listed[0]).toBe(`${names[start]} (you)`);
  const [accepter, counterer, poor] = listed.slice(1).map((name) => ({
    name,
    page: pages[names.indexOf(name)] as Page,
  })) as [Seat, Seat, Seat];

  await press(turn, 'Trade');
  await press(turn, 'Give 1 wood');
  await press(turn, 'Get 1 more brick');
  await press(turn, 'Offer to players');

  await expect(poor.page.getByRole('button', { name: 'Accept' })).toBeDisabled();
  await press(poor.page, 'Decline');
  await press(accepter.page, 'Accept');
  await press(counterer.page, 'Change');
  await press(counterer.page, 'Get 1 more wood');
  await press(counterer.page, 'Suggest');

  const offer = turn.getByRole('region', { name: 'Trade offers' });
  const change = `Trade with ${counterer.name}: 2 wood for 1 brick`;
  await expect(offer.getByTitle(`${poor.name}: declined`)).toBeVisible();
  await expect(offer.getByRole('button', { name: change })).toBeVisible();
  const agree = offer.getByRole('button', { name: `Trade with ${accepter.name}` });
  await expect(agree).toBeVisible();
  // An answer can be taken back, and given again.
  await press(accepter.page, 'Accept');
  await expect(agree).toBeHidden();
  await press(accepter.page, 'Accept');
  await expect(agree).toBeVisible();

  // A second offer doesn't replace the first, or stop anyone from building.
  await press(turn, 'Give 1 sheep');
  await press(turn, 'Get 1 more brick');
  await press(turn, 'Offer to players');
  await expect(offer.getByRole('article')).toHaveCount(2);
  await expect(turn.getByRole('button', { name: 'End turn' })).toBeEnabled();

  // Whoever is blocked no longer sees any offers, until they are allowed again.
  const block = turn.getByRole('button', { name: `Block trades with ${accepter.name}` });
  await block.click();
  await expect(offer.getByTitle(`${accepter.name}: blocked`)).toHaveCount(2);
  await expect(accepter.page.getByRole('region', { name: 'Trade offers' })).toBeHidden();
  await block.click();
  await expect(accepter.page.getByRole('article')).toHaveCount(2);
  await turn.getByRole('button', { name: change }).click();

  // Everyone hears about it, and the offer is gone.
  for (const { page } of [accepter, poor]) {
    const log = page.getByRole('region', { name: 'Game log' });
    await expect(log.getByText(`gave ${counterer.name} 2 wood for 1 brick.`)).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(1);
  }
  await expect(counterer.page.getByText('gave you 2 wood for 1 brick.')).toBeVisible();
});

test('the log can be hidden, and the invite button copies the link', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  const log = first.getByRole('region', { name: 'Game log' });
  await place(first);
  await expect(log.getByText('You built a road.')).toBeVisible();
  await expect(second.getByText(/^(Ana|Ben) built a road\.$/)).toBeVisible();

  const board = first.getByRole('img', { name: 'The island' });
  await press(first, 'Log');
  await expect(log).toBeHidden();
  await expect(board).toBeVisible();
  // The latest entry stays in view.
  await expect(first.getByText('You built a road.')).toBeVisible();
  await press(first, 'Log');
  await expect(log).toBeVisible();

  // Stands in for the real clipboard, which belongs to whoever runs the tests.
  await first.evaluate(() => {
    navigator.clipboard.writeText = async (text) => {
      document.title = text;
    };
  });
  await press(first, 'Invite');
  await expect(first.getByRole('button', { name: 'Link copied' })).toBeVisible();
  await expect(first).toHaveTitle(link);

  await first.getByRole('button', { name: 'Players 2/4' }).click();
  await expect(first.getByRole('button', { name: 'Leave room' })).toBeVisible();

  // Nothing is wider than a phone's screen.
  await first.setViewportSize({ width: 390, height: 844 });
  expect(await first.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('the host sets up the game, and the rules apply to the match', async ({ browser }) => {
  const { pages, link } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  const setup = ben.getByRole('region', { name: 'Game setup' }).getByRole('listitem');
  await expect(setup.filter({ hasText: 'Points to win' })).toContainText('10');
  await expect(ben.getByRole('switch')).toHaveCount(0);

  await press(ana, 'Points to win: more');
  await expect(setup.filter({ hasText: 'Points to win' })).toContainText('11');
  await ana.getByRole('switch', { name: 'Catch-up tokens' }).click();
  await expect(setup.filter({ hasText: 'Catch-up tokens' })).toContainText('On');
  await expect(setup.filter({ hasText: 'Fairer dice' })).toContainText('Off');
  await ana.reload();
  await expect(ana.getByRole('switch', { name: 'Catch-up tokens' })).toBeChecked();

  await begin(pages);
  for (const page of pages) await expect(points(page, '0/11')).toHaveCount(2);
  // The rules can be read during the match, but not changed.
  await press(ana, 'Rules');
  await expect(ana.getByText("The rules can't change during a match.")).toBeVisible();
  await expect(ana.getByRole('switch')).toHaveCount(0);
  await ana.keyboard.press('Escape');

  await editMatch<State>(link, (state) => {
    state.phase = { name: 'building' };
    state.tokens = [6, 0];
    state.hands = [
      { wood: 0, brick: 0, sheep: 1, wheat: 0, ore: 0 },
      { wood: 0, brick: 1, sheep: 0, wheat: 0, ore: 0 },
    ];
  });
  await Promise.all(pages.map((page) => page.reload()));
  const turn = ana.getByRole('status').filter({ hasText: /^(Your turn|Waiting for Ben)$/ });
  const [first, second] = (await turn.textContent()) === 'Your turn' ? [ana, ben] : [ben, ana];
  await press(first, 'Trade');
  for (let i = 0; i < 4; i++) await press(first, 'Give 1 token');
  await press(first, 'Get 1 more ore');
  await press(first, 'Trade with the bank');
  await expect(second.getByText('gave the bank 4 tokens for 1 ore.')).toBeVisible();
  await expect(first.getByRole('button', { name: 'Trade with the bank' })).toBeDisabled();

  await press(first, 'Give 1 sheep');
  for (let i = 0; i < 2; i++) await press(first, 'Give 1 token');
  await press(first, 'Get 1 more brick');
  await press(first, 'Offer to players');
  await press(second, 'Accept');
  for (const page of pages) {
    await expect(page.getByText('1 sheep, 2 tokens for 1 brick.')).toBeVisible();
  }
});

test('the turn timer counts down, stops while paused, and ends the turn', async ({ browser }) => {
  const { pages, link } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  await ana.getByRole('combobox', { name: 'Turn timer' }).selectOption('1 minute');
  await expect(ben.getByRole('listitem').filter({ hasText: 'Turn timer' })).toContainText(
    '1 minute',
  );
  await begin(pages);
  // The first player to place gets a minute more.
  for (const page of pages) {
    await expect(page.getByRole('timer')).toHaveText(/^(2:00|1:5\d)$/);
  }

  await press(ana, 'Pause game');
  await expect(ana.getByRole('button', { name: 'Resume game' })).toBeEnabled();
  const stopped = (await ben.getByRole('timer').textContent()) as string;
  await ben.waitForTimeout(1500);
  await expect(ben.getByRole('timer')).toHaveText(stopped);
  await press(ana, 'Resume game');
  await expect(ben.getByRole('timer')).not.toHaveText(stopped);

  // The first player does nothing, so their pieces are placed for them.
  await setTimeLeft(link, 2500);
  await ben.reload();
  for (const page of pages) {
    await expect(page.getByText(/ran out of time\.$/)).toBeVisible();
    await expect(points(page, '1/10')).toHaveCount(1);
    await expect(page.getByRole('timer')).toHaveText(/^(1:00|0:5\d)$/);
  }

  // Doing something gives the turn more time, and everyone sees it.
  await editMatch<State>(link, (state) => {
    state.phase = { name: 'building' };
    state.hands = state.hands.map(() => ({ wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 }));
  });
  await Promise.all(pages.map((page) => page.reload()));
  // Only the player whose turn it is can press it.
  await Promise.any(
    pages.map((page) => page.getByRole('button', { name: /^Development card/ }).click()),
  );
  await Promise.all(pages.map((page) => expect(page.getByText('+20s')).toBeVisible()));
  for (const page of pages) await expect(page.getByRole('timer')).toHaveText(/^1:[01]\d$/);
});

test('the host picks a map, which sets how many can play', async ({ browser }) => {
  const map = (page: Page) => page.getByRole('combobox', { name: 'Map' });
  const names = ['Ana', 'Ben', 'Cas', 'Dee', 'Eli'];
  const { pages } = await openTable(browser, 'sheep-for-brick', names, async (host) => {
    await expect(host.getByRole('heading', { name: 'Regular map' })).toBeVisible();
    await map(host).selectOption({ label: 'Expanded (5–6 players)' });
    await expect(host.getByRole('heading', { name: 'Expanded map' })).toBeVisible();
    await expect(host.getByText('Waiting for 4 more players.')).toBeVisible();
  });
  const ana = pages[0] as Page;
  await expect(pages[4]?.getByRole('heading', { name: 'Expanded map' }) as Locator).toBeVisible();
  await map(ana).selectOption({ label: 'Regular (2–4 players)' });
  await expect(ana.getByText('That only fits 4 players, and 5 are here.')).toBeVisible();
  await expect(ana.getByRole('heading', { name: 'Expanded map' })).toBeVisible();

  await begin(pages);
  for (const page of pages) await expect(points(page, '0/10')).toHaveCount(5);
  const counts = await Promise.all(pages.map((page) => spots(page, 'settlement').count()));
  expect(counts.sort()).toEqual([0, 0, 0, 0, 80]);
});

test('nothing covers the places to build on a map that fills the corner', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben'], (host) =>
    host.getByRole('combobox', { name: 'Map' }).selectOption({ label: 'Islands (2–4 players)' }),
  );
  await begin(pages);
  const counts = await Promise.all(
    pages.map(async (page) => {
      await expect(points(page, '0/10')).toHaveCount(2);
      const box = await page.locator('.sfb-status').boundingBox();
      const places = await spots(page, 'settlement').all();
      const boxes = await Promise.all(places.map((place) => place.boundingBox()));
      expect(boxes.every((place) => place && box && place.y >= box.y + box.height)).toBe(true);
      return places.length;
    }),
  );
  expect(Math.max(...counts)).toBeGreaterThan(60);
});

test('a player draws a map, saves it and hosts a game on it', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben'], async (host) => {
    const opening = host.waitForEvent('popup');
    await host.getByRole('link', { name: 'Make, edit or share maps' }).click();
    const editor = await opening;
    await editor.getByRole('link', { name: 'New map' }).click();
    await editor.getByLabel('Name').fill('Two rows');
    await press(editor, 'Clear');
    await expect(editor.getByText('Add at least 5 land hexes')).toBeVisible();
    const hex = (row: number, column: number) =>
      editor.getByRole('button', { name: `Row ${row}, hex ${column}:` });

    // Draws the first row by dragging, and the second by keyboard.
    const [from, to] = [await hex(3, 2).boundingBox(), await hex(3, 8).boundingBox()];
    if (!from || !to) throw new Error('The canvas is missing.');
    const y = from.y + from.height / 2;
    await editor.mouse.move(from.x + from.width / 2, y);
    await editor.mouse.down();
    await editor.mouse.move(to.x + to.width / 2, y, { steps: 30 });
    await editor.mouse.up();
    for (const column of [2, 3, 4, 5, 6, 7]) await hex(4, column).press('Enter');
    await expect(editor.getByRole('button', { name: /^Row .*: any resource$/ })).toHaveCount(13);
    await press(editor, 'desert');
    await hex(4, 4).click();
    await expect(editor.getByText('13 hexes, for 2 to 4 players.')).toBeVisible();

    // Fixes an ore hex with an 8, and a port that is the only one.
    await press(editor, 'ore');
    await hex(3, 2).click();
    await press(editor, 'Numbers');
    await press(editor, '8');
    await hex(3, 2).click();
    await press(editor, 'Ports');
    await press(editor, 'sheep 2:1');
    await editor.getByRole('button', { name: 'Row 3, hex 2, left: no port' }).click();
    await editor.getByLabel('Add shuffled ports on the rest of the coast').uncheck();
    await expect(editor.getByText('left open is shuffled')).toBeVisible();
    await press(editor, 'Save');
    await expect(editor.getByRole('status')).toHaveText('Saved');
    await editor.reload();
    await expect(editor.getByLabel('Name')).toHaveValue('Two rows');
    await expect(editor.getByRole('button', { name: /^Row .*: any resource$/ })).toHaveCount(11);
    await expect(editor.getByRole('button', { name: 'Row 3, hex 2: ore 8' })).toBeVisible();
    await expect(editor.getByRole('img', { name: 'Row 3, hex 2, left: sheep port' })).toBeVisible();

    // A copy is a map of its own.
    await editor.getByRole('link', { name: '← My maps' }).click();
    await press(editor, 'Copy Two rows');
    await press(editor, 'Copy Two rows');
    await expect(editor.getByRole('link', { name: 'Edit Two rows copy 2' })).toBeVisible();
    await editor.getByRole('link', { name: 'Edit Two rows copy', exact: true }).click();
    await expect(editor.getByRole('button', { name: 'Row 3, hex 2: ore 8' })).toBeVisible();
    await editor.close();

    // The list refreshes when the host comes back to the room.
    await host.evaluate(() => window.dispatchEvent(new Event('focus')));
    const map = host.getByRole('combobox', { name: 'Map' });
    await expect(map.getByRole('option', { name: 'Two rows', exact: true })).toBeAttached();
    await map.selectOption({ label: 'Two rows' });
    await expect(host.getByRole('heading', { name: 'Two rows' })).toBeVisible();
  });
  await expect((pages[1] as Page).getByRole('heading', { name: 'Two rows' })).toBeVisible();
  await begin(pages);
  const counts = await Promise.all(
    pages.map(async (page) => {
      await expect(points(page, '0/10')).toHaveCount(2);
      await expect(page.locator('.sfb-port-rate')).toHaveText(['2:1']);
      return spots(page, 'settlement').count();
    }),
  );
  // A row of 7 has 30 corners, and the 6 below add 13.
  expect(counts.sort((a, b) => a - b)).toEqual([0, 43]);
});

test('fog hides the map until someone builds, and chaos moves the numbers', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben'], async (host) => {
    await host
      .getByRole('combobox', { name: 'Fog of war' })
      .selectOption({ label: 'Full: hide everything' });
    const chaos = host.getByRole('switch', { name: 'Chaos mode' });
    await chaos.click();
    await expect(chaos).toBeChecked();
  });
  const [ana, ben] = pages as [Page, Page];
  await begin(pages);
  const unknown = (page: Page) => page.locator('.sfb-unknown');
  for (const page of pages) await expect(unknown(page)).toHaveCount(19);

  const turn = ana.getByRole('status').filter({ hasText: /^(Your turn|Waiting for Ben)$/ });
  await expect(turn).toBeVisible();
  const [first, second] = (await turn.textContent()) === 'Your turn' ? [ana, ben] : [ben, ana];
  await first
    .getByRole('button', { name: 'Build settlement at unexplored, unexplored, unexplored' })
    .first()
    .click();
  for (const page of pages) await expect(unknown(page)).toHaveCount(16);
  await expect(second.getByText(/^(Ana|Ben) discovered .*, .*, .*\.$/).first()).toBeVisible();
  await spots(first, 'road').first().click();
  for (const page of [second, second, first]) await place(page);
  await press(first, 'Roll the dice');
  for (const page of pages) {
    await expect(page.getByText('Chaos mode: the numbers moved.').first()).toBeVisible();
  }
});

test('a knight moves the Merchant, and the king needs a clear lead for a round', async ({
  browser,
}) => {
  const { pages, link } = await openTable(
    browser,
    'sheep-for-brick',
    ['Ana', 'Ben'],
    async (host) => {
      await host
        .getByRole('combobox', { name: 'The Rogue' })
        .selectOption({ label: 'Moves on every roll' });
      for (const name of ['The Merchant', 'King of the hill']) {
        const option = host.getByRole('switch', { name });
        await option.click();
        await expect(option).toBeChecked();
      }
    },
  );
  const [ana, ben] = pages as [Page, Page];
  await begin(pages);
  await expect(points(ana, '0/10')).toHaveCount(2);
  const turn = ana.getByRole('status').filter({ hasText: /^(Your turn|Waiting for Ben)$/ });
  await expect(turn).toBeVisible();
  const [first, second] = (await turn.textContent()) === 'Your turn' ? [ana, ben] : [ben, ana];
  for (const page of [first, second, second, first]) await place(page);

  // Every number is the same, so any roll but a 7 pays. The robber is out of the way.
  await editMatch<State>(link, (state) => {
    for (const hex of state.hexes) if (hex.token) hex.token = 8;
    state.phase = { name: 'building' };
    if (state.cards) state.cards.held[0] = [{ card: 'knight', isNew: false }];
  });
  for (const page of pages) await page.reload();
  await playCard(first, 'Knight');
  const choice = first.getByRole('region', { name: 'Your knight' });
  await expect(robberSpots(first)).toHaveCount(0);
  await choice.getByRole('button', { name: 'The robber' }).click();
  await expect(choice).toBeHidden();
  await expect(robberSpots(first)).toHaveCount(18);
  // The Rogue could move too.
  await press(first, 'Move something else');
  await choice.getByRole('button', { name: 'The Merchant' }).click();
  const merchantSpots = first.getByRole('button', { name: /^Move the Merchant to / });
  // Everywhere but the desert, where it starts.
  await expect(merchantSpots).toHaveCount(18);
  await merchantSpots.first().click();
  await expect(second.getByText(/^(Ana|Ben) moved the Merchant\.$/).first()).toBeVisible();
  await expect(second.locator('.sfb-merchant')).toBeAttached();

  // Both players are owed cards from the Merchant.
  await editMatch<State>(link, (state) => {
    state.phase = { name: 'choosing', owed: [1, 2] };
  });
  for (const page of pages) await page.reload();
  for (const [page, count] of [
    [second, 2],
    [first, 1],
  ] as const) {
    const panel = page.getByRole('region', { name: 'The Merchant' });
    await expect(panel).toBeVisible();
    const add = panel.getByRole('button', { name: /add 1/, disabled: false });
    for (let i = 0; i < count; i++) await add.first().click();
    await panel.getByRole('button', { name: 'Take these' }).click();
    await expect(panel).toBeHidden();
  }

  // Buying a card is a move, after which the hidden point reaches the target.
  await editMatch<State>(link, (state) => {
    state.target = 3;
    if (state.cards) state.cards.held[0] = [{ card: 'point', isNew: false }];
    state.hands[0] = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
  });
  for (const page of pages) await page.reload();
  await first.getByRole('button', { name: /^Development card costs/ }).click();
  await expect(second.getByText(/^(Ana|Ben) reached \d points!/).first()).toBeVisible();
  await expect(second.getByTitle(/^King of the hill/)).toBeVisible();
  await press(first, 'End turn');
  await press(second, 'Roll the dice');
  await expect(first.getByText(/^The Rogue moved/).first()).toBeVisible();
  await expect(first.locator('.sfb-rogue')).toBeAttached();
  await editMatch<State>(link, (state) => {
    state.phase = { name: 'building' };
  });
  await second.reload();
  await press(second, 'End turn');
  await expect(first.getByText(/won the game!/).first()).toBeVisible();
});

test('awards and robberies are announced, and the end shows how the match went', async ({
  browser,
}) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  await editMatch<State>(link, (state) => {
    const { corners } = layOut(state.hexes);
    const other = 1 - state.turn;
    state.phase = { name: 'building' };
    state.knights = [2, 2];
    state.robber = -1;
    // Beside every hex, so there is always someone to rob.
    state.buildings = corners.map((_, corner) =>
      corner % 2 === 0 ? { seat: other, isCity: false } : null,
    );
    state.target = 100;
    state.hands = state.hands.map(() => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 2 }));
    if (state.cards) state.cards.held[state.turn] = [{ card: 'knight', isNew: false }];
    state.rolled = [1, 3, 4, 6, 9, 11, 8, 7, 5, 2, 1];
  });
  for (const page of [first, second]) await page.reload();

  await playCard(first, 'Knight');
  for (const page of [first, second]) {
    await expect(page.getByText(/(have|has) the largest army \+2$/)).toBeVisible();
  }
  await robberSpots(first).first().click();
  await expect(second.getByText(/robbed you$/)).toBeVisible();
  await expect(first.getByText(/^You robbed (Ana|Ben)$/)).toBeVisible();
  // They go away by themselves.
  await expect(second.getByText(/robbed you$/)).toBeHidden();
  await expect(second.getByText(/^(Ana|Ben) took the largest army\.$/)).toBeVisible();

  await editMatch<State>(link, (state) => {
    // Another knight brings the army, and with it the win.
    state.target = 2;
    state.largestArmy = null;
    state.played = false;
    if (state.cards) state.cards.held[state.turn] = [{ card: 'knight', isNew: false }];
  });
  await first.reload();
  await playCard(first, 'Knight');
  for (const page of [first, second]) {
    const end = page.getByRole('dialog');
    await expect(end.getByRole('region', { name: 'Dice rolled' })).toBeVisible();
    await expect(end.getByTitle('7: rolled 11 times')).toBeVisible();
    const stolen = end.getByRole('row', { name: 'Cards stolen' }).getByRole('cell');
    await expect(stolen.filter({ hasText: '1' })).toHaveCount(1);
  }
  // Once the confetti has fallen, none of it is left on top of the numbers.
  const confetti = first.locator('.confetti span');
  await expect(confetti).not.toHaveCount(0);
  const left = () =>
    confetti.evaluateAll(
      (all) => all.filter((one) => getComputedStyle(one).opacity !== '0').length,
    );
  await expect.poll(left, { timeout: 15_000 }).toBe(0);
});

test('the host changes the deck, saves it and uses it again', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  const deck = ben
    .getByRole('region', { name: 'Game setup' })
    .getByRole('listitem')
    .filter({ hasText: 'Development cards' });
  await expect(deck).toContainText('25 cards');

  await ana.getByRole('switch', { name: 'Custom cards' }).click();
  for (const card of ['Deny Development', 'Personal Roll', 'Card Thief', 'Demolitionist']) {
    await ana.getByRole('switch', { name: card }).click();
    await expect(ana.getByRole('switch', { name: card })).toBeChecked();
  }
  await expect(deck).toContainText('75 cards');
  await expect(deck).toContainText('Card Thief 2');

  await press(ana, 'Advanced');
  await press(ana, 'Save');
  await expect(ana.getByText('Enter a name first.')).toBeVisible();
  const count = (card: string) => ana.getByRole('spinbutton', { name: card });
  await count('Spy').fill('5');
  await count('Spy').press('Enter');
  await expect(deck).toContainText('Spy 5');
  await press(ana, 'Card Thief: fewer');
  await expect(deck).toContainText('Card Thief 1');
  await count('Knight').fill('10');
  await count('Knight').press('Enter');
  await expect(deck).toContainText('Knight 10');
  await press(ana, 'Set knights and victory points automatically');
  await expect(deck).not.toContainText('Knight 10');

  const total = (await deck.textContent())?.match(/\d+ cards/)?.[0] as string;
  await ana.getByLabel('Save this deck').fill('Spies');
  await press(ana, 'Save');
  const decks = ana.getByRole('combobox', { name: 'Deck' });
  await expect(decks.getByRole('option', { selected: true })).toHaveText('Spies');
  await decks.selectOption('Original');
  await expect(deck).toContainText('25 cards');

  // It is there in any room.
  await ana.goto('/games/sheep-for-brick');
  await press(ana, 'Create a room');
  await ana.waitForURL('**/rooms/*');
  await press(ana, 'Advanced');
  await decks.selectOption('Spies');
  await expect(ana.getByText(total)).toBeVisible();
  // Changes can go back into the same deck.
  await press(ana, 'Spy: more');
  await expect(decks.getByRole('option', { selected: true })).toHaveText('Spies (changed)');
  await press(ana, 'Save changes');
  await expect(decks.getByRole('option', { selected: true })).toHaveText('Spies');
  await decks.selectOption('Original');
  await expect(count('Knight')).toHaveValue('14');
  await decks.selectOption('Spies');
  await expect(count('Spy')).toHaveValue('6');
  ana.once('dialog', (dialog) => dialog.accept());
  await press(ana, 'Delete');
  await expect(decks.getByRole('option')).toHaveText(['Not saved', 'Original']);
});

test('decks and maps can be edited and shared, and copied from a match', async ({ browser }) => {
  const { ana, ben } = await startMatch(browser, 'sheep-for-brick');
  const shareLink = async (name: string) => {
    await press(ana, `Share ${name}`);
    return ana.getByLabel(`Link to ${name}`).inputValue();
  };
  const count = (page: Page, card: string) => page.getByRole('spinbutton', { name: card });

  // A match that ends early can be copied too.
  await ben.getByRole('button', { name: /^Players/ }).click();
  ben.once('dialog', (dialog) => dialog.accept());
  await press(ben, 'Leave room');
  const end = ana.getByRole('dialog');
  await end.getByRole('button', { name: 'Copy this map' }).click();
  await expect(end.getByRole('link', { name: 'Saved. Edit your map' })).toBeVisible();

  await ana.goto('/games/sheep-for-brick');
  await ana.getByRole('link', { name: 'My maps' }).click();
  await ana.getByRole('link', { name: /^Edit Map of/ }).click();
  await expect(
    ana.getByText('19 hexes, for 2 to 4 players. It looks like this in every game.'),
  ).toBeVisible();
  await expect(ana.getByRole('button', { name: /^Row .*: any resource/ })).toHaveCount(0);
  await ana.getByLabel('Name').fill('Our island');
  await press(ana, 'Save');
  await expect(ana.getByRole('status')).toHaveText('Saved');
  await ana.getByRole('link', { name: '← My maps' }).click();
  const map = await shareLink('Our island');
  await ana.setViewportSize({ width: 390, height: 760 });

  // Decks have the same pages.
  await ana.goto('/games/sheep-for-brick');
  await ana.getByRole('link', { name: 'My decks' }).click();
  await ana.getByRole('link', { name: 'New deck' }).click();
  await ana.getByLabel('Name').fill('Peaceful');
  await count(ana, 'Knight').fill('3');
  await count(ana, 'Knight').press('Enter');
  await press(ana, 'Save');
  await expect(ana.getByRole('status')).toHaveText('Saved');
  await ana.setViewportSize({ width: 1280, height: 720 });
  await ana.reload();
  await expect(count(ana, 'Knight')).toHaveValue('3');
  await count(ana, 'Knight').fill('4');
  await count(ana, 'Knight').press('Enter');
  await ana.getByLabel('Name').fill('Calm');
  await press(ana, 'Save');
  await expect(ana.getByRole('status')).toHaveText('Saved');
  await ana.getByRole('link', { name: '← My decks' }).click();
  await expect(ana.getByRole('listitem')).toHaveCount(1);
  const deck = await shareLink('Calm');

  await ben.goto(deck);
  await expect(ben.getByRole('heading', { name: 'A deck from Ana' })).toBeVisible();
  await expect(ben.getByText('Knight 4')).toBeVisible();
  await press(ben, 'Save to my decks');
  await expect(count(ben, 'Knight')).toHaveValue('4');
  await ben.goto(map);
  await expect(ben.getByRole('heading', { name: 'Our island' })).toBeVisible();
  await press(ben, 'Save to my maps');
  await expect(ben.getByLabel('Name')).toHaveValue('Our island');

  // Everyone who played can also copy it later, from their profile.
  await ben.goto('/');
  await ben.getByRole('link', { name: /Ben/ }).first().click();
  await press(ben, 'Copy this map');
  await expect(ben.getByRole('link', { name: 'Saved. Edit your map' })).toBeVisible();

  await press(ana, 'Stop sharing');
  await expect(ana.getByLabel('Link to Calm')).toBeHidden();
  await ben.goto(deck);
  await expect(ben.getByText('This link no longer works.')).toBeVisible();
});

test('custom cards can be denied, and are played on players and places', async ({ browser }) => {
  const { pages, link } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben'], (host) =>
    host.getByRole('switch', { name: 'Custom cards' }).click(),
  );
  await begin(pages);
  const [ana, ben] = pages as [Page, Page];
  const turn = ana.getByRole('status').filter({ hasText: /^(Your turn|Waiting for Ben)$/ });
  const isAna = (await turn.textContent()) === 'Your turn';
  const [first, second] = isAna ? [ana, ben] : [ben, ana];
  const other = isAna ? 'Ben' : 'Ana';
  for (const page of [first, second, second, first]) await place(page);
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();

  /** The first player's turn, after rolling, with this card. The second one can deny. */
  const hold = async (card: 'spy' | 'demolish' | 'surveyor' | 'knight') => {
    await editMatch<State>(link, (state) => {
      const { cards } = state;
      if (!cards) throw new Error('No development cards.');
      cards.held = [[{ card, isNew: false }], [{ card: 'deny', isNew: false }]];
      cards.deck.push('deny');
      state.deckCounts = { ...state.deckCounts, deny: 4 } as State['deckCounts'];
      state.hands = [
        { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 },
        { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 3 },
      ];
      state.phase = { name: 'building' };
      state.played = false;
    });
    await Promise.all([first.reload(), second.reload()]);
  };

  await hold('spy');
  await openCard(first, 'Spy');
  await first.getByRole('region', { name: 'Spy' }).getByRole('button', { name: other }).click();
  await expect(first.getByText('Someone may deny your Spy.')).toBeVisible();
  await expect(second.getByText('Used on you.')).toBeVisible();
  await press(second, 'Let it happen');
  await expect(first.getByText('Choose one to take.')).toBeVisible();
  await press(first, 'Take 1 ore of 3');
  await expect(second.getByText(/spied on you and took 1 ore\./)).toBeAttached();

  await hold('demolish');
  await openCard(first, 'Demolitionist');
  await press(first, 'Choose a road');
  await first
    .getByRole('button', { name: /^Demolish road / })
    .first()
    .click();
  await press(second, 'Deny it');
  await expect(first.getByText(/denied you the Demolitionist\./)).toBeAttached();
  await expect(canEnd(first)).toBeVisible();

  // Nobody answers, so it happens by itself.
  await hold('surveyor');
  await openCard(first, 'Surveyor');
  await press(first, 'Choose on the map');
  const hexes = first.getByRole('button', { name: /^Swap the number of / });
  const before = await hexes.count();
  await hexes.first().click();
  await expect(first.getByText('Choose the hex to swap its number with.')).toBeVisible();
  expect(await hexes.count()).toBeLessThan(before);
  await hexes.first().click();
  await expect(second.getByRole('button', { name: 'Deny it' })).toBeVisible();
  await expect(first.getByText(/^You swapped the numbers of /)).toBeAttached({ timeout: 10_000 });
});

test('a knight can move the Rogue instead of the robber', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
  await editMatch<State>(link, (state) => {
    if (state.cards) state.cards.held[0] = [{ card: 'knight', isNew: false }];
    state.rules = { ...state.rules, rogue: 'seven' } as State['rules'];
    state.phase = { name: 'building' };
  });
  await Promise.all([first.reload(), second.reload()]);
  await playCard(first, 'Knight');
  await press(first, 'The robber');
  await expect(robberSpots(first)).toHaveCount(18);
  await press(first, 'Move the Rogue instead');
  await first
    .getByRole('button', { name: /^Move the Rogue to / })
    .first()
    .click();
  await expect(second.getByText(/ moved the Rogue/)).toBeAttached();
  await expect(canEnd(first)).toBeVisible();
});

test('clicking the map builds, and it zooms and moves', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
  await editMatch<State>(link, (state) => {
    state.hands[0] = { wood: 1, brick: 1, sheep: 0, wheat: 2, ore: 3 };
    state.phase = { name: 'building' };
  });
  await Promise.all([first.reload(), second.reload()]);

  // One click only shows it, and clicking elsewhere takes it back.
  await expect(spots(first, 'city')).toHaveCount(2);
  const check = first.getByRole('button', { name: /^Build /, pressed: true });
  await spots(first, 'road').first().click();
  await expect(check).toHaveText('✓');
  await expect(
    first.getByText('Click the ✓ to build this road for 1 wood, 1 brick.'),
  ).toBeVisible();
  const map = first.getByRole('img', { name: 'The island' });
  await map.click({ position: { x: 5, y: 5 } });
  await expect(check).toHaveCount(0);

  const widthOf = async () => (await map.boundingBox())?.width ?? 0;
  const usual = await widthOf();
  const sea = await first.locator('.sfb-sea').boundingBox();
  if (!sea) throw new Error('No map.');
  const middle = { x: sea.x + sea.width / 2, y: sea.y + sea.height / 2 };
  await first.mouse.move(middle.x, middle.y);
  await first.mouse.wheel(0, -500);
  await expect.poll(widthOf).toBeGreaterThan(usual * 1.3);
  await press(first, 'Zoom in');
  const from = await map.boundingBox();
  // Wherever the mouse goes down or up, moving the map builds nothing.
  await spots(first, 'road').first().hover();
  await first.mouse.down();
  await first.mouse.move(middle.x, middle.y - 60, { steps: 5 });
  await first.mouse.move(middle.x + 70, middle.y - 90, { steps: 5 });
  await first.mouse.up();
  expect(await map.boundingBox()).not.toEqual(from);
  await expect(check).toHaveCount(0);
  await press(first, 'Show the map as it was');
  await expect.poll(widthOf).toBeCloseTo(usual, 0);

  await spots(first, 'road').first().click();
  await check.click();
  await expect(second.locator('.sfb-road')).toHaveCount(5);
  await spots(first, 'city').first().click();
  await check.click();
  await expect(points(second, '3/10')).toBeVisible();

  // Two fingers moving apart.
  const touch = await first.context().newCDPSession(first);
  const fingers = (type: 'touchStart' | 'touchMove', apart: number) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [-apart, apart].map((x, id) => ({ x: middle.x + x, y: middle.y, id })),
    });
  const before = await widthOf();
  await fingers('touchStart', 40);
  for (const apart of [50, 60, 80]) await fingers('touchMove', apart);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(widthOf).toBeCloseTo(before * 2, 0);
});

test('a knight before rolling does not replay the last roll', async ({ browser }) => {
  const { first, second, link } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
  // The first player rolls something that pays, and it's the second player's turn with a knight.
  await editMatch<State>(link, (state) => {
    for (const hex of state.hexes) if (hex.terrain !== 'desert') hex.token = 7;
    if (state.cards) state.cards.held[1] = [{ card: 'knight', isNew: false }];
    const hexes = state.hexes.flatMap(({ token }, i) => (token ? [i] : []));
    state.roll = {
      dice: [3, 4],
      gains: state.hands.map(() => ({ wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 1 })),
      hexes,
      blocked: [],
    };
    state.phase = { name: 'rolling' };
    state.turn = 1;
  });
  await Promise.all([first.reload(), second.reload()]);
  await playCard(second, 'Knight');
  await expect(robberSpots(second)).toHaveCount(18);
  await expect(second.locator('.sfb-paying')).toHaveCount(0);
});

test('players vote for a new map, and move a starting road', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben'], async (host) => {
    await host.getByRole('switch', { name: 'Vote on the map' }).click();
    await host.getByRole('switch', { name: 'Move a starting road' }).click();
  });
  await begin(pages);
  for (const page of pages) await expect(page.getByText('Play on this map?')).toBeVisible();
  for (const page of pages) await page.getByRole('button', { name: 'New map' }).click();
  for (const page of pages) await expect(page.getByText('And this one?')).toBeVisible();
  // One of the two is enough to keep it.
  await pages[0]?.getByRole('button', { name: 'Keep it' }).click();
  await expect(pages[0]?.getByText('And this one?') as Locator).toBeHidden();

  const mine = pages[0] as Page;
  const isFirst = await mine.getByText('You are first.').isVisible();
  const [first, second] = (isFirst ? pages : pages.toReversed()) as [Page, Page];
  for (const page of [first, second, second, first]) await place(page);
  const movable = first.getByRole('button', { name: /^Move the road / });
  await expect(movable).toHaveCount(2);
  await movable.first().click();
  await press(first, 'Another road');
  await movable.last().click();
  await first
    .getByRole('button', { name: /^Put the road / })
    .first()
    .click();
  await expect(second.getByText('moved a road.')).toBeAttached();
  await press(second, 'Keep my roads');
  await expect(first.getByRole('button', { name: 'Roll the dice' })).toBeVisible();
});

test('players write to each other in the game log', async ({ browser }) => {
  const { ana, ben, first, second } = await startMatch(browser, 'sheep-for-brick');
  const log = (page: Page) => page.getByRole('region', { name: 'Game log' });
  const say = async (page: Page, text: string) => {
    await page.getByLabel('Message').fill(text);
    await page.getByLabel('Message').press('Enter');
  };
  await say(ana, 'Good luck!');
  for (const page of [ana, ben]) await expect(log(page).getByText('Good luck!')).toBeVisible();
  await place(first);
  await expect(log(second).getByRole('listitem')).toHaveCount(3);
  await say(ben, 'You too');
  // In the order it happened, with the newest first in the page and last on the screen.
  await expect(log(ana).getByRole('listitem').first()).toContainText('You too');
  await expect(log(ana).getByRole('listitem').last()).toContainText('Good luck!');

  // With the log hidden, the button counts what is new.
  await press(ben, 'Log');
  await say(ana, 'Sheep for brick?');
  await expect(ben.getByRole('button', { name: 'Log 1' })).toBeVisible();
  await ben.getByRole('button', { name: 'Log 1' }).click();
  await expect(log(ben).getByText('Sheep for brick?')).toBeVisible();
  await expect(ben.getByRole('button', { name: 'Log', exact: true })).toBeVisible();
  await ben.reload();
  await expect(log(ben).getByText('Good luck!')).toBeVisible();
});

test('the home page has pictures, and players can change their name', async ({ browser }) => {
  const { page } = await signUp(browser, 'Ana', '/');
  await expect(page.locator('.tile > svg')).toHaveCount(5);
  await page.getByTitle('Your profile').click();
  await press(page, 'Change name');
  await page.getByLabel('Display name').fill('Captain Sheep');
  await press(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Captain Sheep' })).toBeVisible();
  await expect(page.getByTitle('Your profile')).toContainText('Captain Sheep');
});
