import { expect, type Page, test } from '@playwright/test';
import type { State } from '../games/sheep-for-brick/src/index.ts';
import { editMatch, press, startMatch } from './players.ts';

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
    await expect(other.getByText('Rolled 7')).toBeVisible();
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
    await expect(page.getByRole('cell', { name: '2 of 10' })).toHaveCount(2);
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

test('a 7 makes players discard and moves the robber', async ({ browser }) => {
  const { first, second } = await startMatch(browser, 'sheep-for-brick');
  for (const page of [first, second, second, first]) await place(page);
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
      state.played = null;
    });
    await Promise.all([first.reload(), second.reload()]);
  };
  await nextTurn();

  await press(first, 'Play Road building');
  for (let i = 0; i < 2; i++) {
    await expect(first.getByText(i === 0 ? 'Place 2 free roads.' : 'Place 1 more')).toBeVisible();
    await spots(first, 'road').first().click();
  }
  await expect(canEnd(first)).toBeVisible();
  await expect(second.getByText('played road building.')).toBeVisible();
  await expect(first.getByRole('button', { name: 'Play Knight' })).toBeDisabled();

  await nextTurn();
  await press(first, 'Play Monopoly');
  await press(first, 'Take all wood');
  await expect(second.getByText('played monopoly and got 3 wood.')).toBeVisible();

  await nextTurn();
  await press(first, 'Play Year of plenty');
  for (let i = 0; i < 2; i++) await first.getByRole('button', { name: /^Take: add 1 ore/ }).click();
  await press(first, 'Take these');
  await expect(second.getByText('played year of plenty and got 2 ore.')).toBeVisible();

  await first.getByRole('button', { name: /^Development card/ }).click();
  await expect(first.getByRole('cell', { name: '3 of 5' })).toBeVisible();
  // The second player can't tell that the new card is a point.
  await expect(second.getByRole('cell', { name: '2 of 5' })).toHaveCount(2);

  await nextTurn();
  await press(first, 'Play Knight');
  await expect(first.getByRole('status').filter({ hasText: 'You won!' })).toBeVisible();
  await expect(second.getByRole('cell', { name: '5 of 5' })).toBeVisible();
});
