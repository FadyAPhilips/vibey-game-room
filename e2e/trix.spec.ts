import { expect, type Page, test } from '@playwright/test';
import { cardOf } from '../games/trix/src/cards.ts';
import type { State } from '../games/trix/src/index.ts';
import { editMatch, press, startTable } from './players.ts';

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan'];
const UPRIGHT = { width: 360, height: 600 };
const ON_ITS_SIDE = { width: 740, height: 340 };

const hand = (page: Page) => page.getByRole('region', { name: 'Your cards' }).getByRole('listitem');
const table = (page: Page) => page.getByRole('region', { name: 'Table', exact: true });
const contract = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });
/** The cards this player may play now. */
const playable = (page: Page) => hand(page).locator('button:enabled');

/** Checks the layout, and takes a picture when asked to. */
async function shoot(page: Page, name: string) {
  await expectNoOverlap(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/trix-${name}.png` });
}

/** No part of the table covers another. */
async function expectNoOverlap(page: Page) {
  const overlaps = await page.evaluate(() => {
    const parts = [
      ...document.querySelectorAll('.trix-player, .trix-table, .trix-news, .trix-mine'),
    ]
      .map((part) => ({ name: part.className, box: part.getBoundingClientRect() }))
      .filter(({ box }) => box.height > 0);
    return parts.flatMap((a, i) =>
      parts
        .slice(i + 1)
        .filter(
          (b) =>
            Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
            Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1,
        )
        .map((b) => `${a.name} and ${b.name}`),
    );
  });
  expect(overlaps).toEqual([]);
}

/** The page of whoever's turn it is. */
async function onTurn(pages: Page[]) {
  let found: Page | undefined;
  await expect(async () => {
    const mine = await Promise.all(
      pages.map((page) =>
        page
          .getByRole('status')
          .filter({ hasText: /^Your turn$/ })
          .count(),
      ),
    );
    expect(mine.filter(Boolean)).toHaveLength(1);
    found = pages[mine.indexOf(1)];
  }).toPass({ intervals: [50] });
  return found as Page;
}

/** Whoever's turn it is plays one of their cards. Their page has the result before this returns. */
async function playNext(pages: Page[], choose = (page: Page) => playable(page).first()) {
  const page = await onTurn(pages);
  const before = await hand(page).count();
  await choose(page).click();
  // The cards are put away once a deal is over.
  await expect.poll(() => hand(page).count(), { intervals: [50] }).toBeLessThan(before);
  return page;
}

test('four players choose contracts, play tricks and see the scores', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'trix', NAMES);
  const reload = () => Promise.all(pages.map((page) => page.reload()));
  for (const page of pages) await expect(hand(page)).toHaveCount(13);
  const owner = await onTurn(pages);
  // The losing contracts can be combined, and the others are played alone.
  await contract(owner, 'Collections').click();
  await contract(owner, 'King of hearts').click();
  await expect(contract(owner, 'Collections')).toHaveAttribute('aria-pressed', 'false');
  await contract(owner, 'Queens').click();
  await expect(owner.getByRole('button', { name: 'Play King of hearts + Queens' })).toBeEnabled();
  await shoot(owner, 'choosing');
  // Also on a small laptop.
  await owner.setViewportSize({ width: 1024, height: 600 });
  await shoot(owner, 'choosing-small');
  await contract(owner, 'King of hearts').click();
  await press(owner, 'Play Queens');
  for (const page of pages) await expect(page.getByText('Queens', { exact: true })).toBeVisible();

  // The owner may lead anything, and the next players have to follow if they can.
  await expect(playable(owner)).toHaveCount(13);
  for (let i = 0; i < 4; i++) {
    if (i === 3) {
      await expect(table(owner).getByRole('listitem')).toHaveCount(3);
      await owner.waitForTimeout(process.env.SHOTS ? 400 : 0);
      await shoot(owner, 'trick');
    }
    await playNext(pages, (page) => playable(page).last());
  }
  for (const page of pages) {
    await expect(page.getByRole('list', { name: 'Last trick' }).getByRole('listitem')).toHaveCount(
      4,
    );
  }

  // The last queen ends the deal, even with cards left.
  await editMatch<State>(link, (state) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((steps) => (state.turn + steps) % 4) as number[];
    const deal = [
      [a, cardOf('clubs', 5)],
      [b, cardOf('clubs', 12)],
      [c, cardOf('clubs', 14)],
      [d, cardOf('clubs', 9)],
    ] as [number, number][];
    for (const [seat, card] of deal) state.hands[seat] = [card, cardOf('spades', 2 + seat)];
    state.trick = [];
    state.penaltyLeft = -25;
  });
  await reload();
  for (const name of ['5 of clubs', 'queen of clubs', 'ace of clubs', '9 of clubs']) {
    await playNext(pages, (page) => page.getByRole('button', { name }));
  }
  for (const page of pages) {
    await expect(page.getByRole('status')).toHaveText('Deal over');
    await expect(table(page).getByRole('row', { name: /^Queens/ })).toContainText('−25');
  }
  await shoot(owner, 'scores');
  for (const page of pages) await press(page, 'Next deal');

  // Queens was played, and the other two can still go together.
  await contract(owner, 'Diamonds').click();
  await contract(owner, 'King of hearts').click();
  await expect(contract(owner, 'Queens')).toHaveCount(0);
  await expect(owner.getByRole('button', { name: 'Play King of hearts + Diamonds' })).toBeEnabled();
  await contract(owner, 'Trix').click();
  await press(owner, 'Play Trix');
  for (const page of pages) {
    await expect(table(page).getByText('spades: waiting for the jack')).toBeAttached();
  }
  for (let i = 0; i < 14; i++) await playNext(pages);
  await shoot(await onTurn(pages), 'trix');
  await shoot(owner, 'trix-small');
});

test('on a phone, Trix fits the screen', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'trix', NAMES);
  const owner = await onTurn(pages);
  const check = async (name: string) => {
    for (const page of pages) {
      for (const size of [UPRIGHT, ON_ITS_SIDE]) {
        await page.setViewportSize(size);
        await shoot(page, `${name}-${page === owner ? 'owner' : 'other'}-${size.width}`);
        const extra = await page.evaluate(() => {
          const { scrollWidth, scrollHeight } = document.documentElement;
          const board = document.querySelector('.trix') as Element;
          const inside = document.querySelector('.trix-table') as Element;
          return [
            scrollWidth - window.innerWidth,
            scrollHeight - window.innerHeight,
            board.scrollHeight - board.clientHeight,
            inside.scrollHeight - inside.clientHeight,
            inside.scrollWidth - inside.clientWidth,
          ];
        });
        expect(extra, `${name} at ${size.width}`).toEqual([0, 0, 0, 0, 0]);
        await expect(hand(page).first().getByRole('button')).toBeInViewport({ ratio: 1 });
        await expect(hand(page).last().getByRole('button')).toBeInViewport({ ratio: 1 });
      }
    }
  };
  for (const page of pages) await expect(hand(page)).toHaveCount(13);
  for (const name of ['King of hearts', 'Queens', 'Diamonds']) await contract(owner, name).click();
  await check('phone-choosing');
  await contract(owner, 'Collections').click();
  await press(owner, 'Play Collections');
  for (let i = 0; i < 4; i++) await playNext(pages);
  for (const page of pages) {
    await expect(page.getByRole('list', { name: 'Last trick' }).getByRole('listitem')).toHaveCount(
      4,
    );
  }
  await check('phone-trick');
  await editMatch<State>(link, (state) => {
    state.contracts = ['trix'];
    state.columns = {
      spades: { low: 2, high: 14 },
      hearts: { low: 9, high: 12 },
      clubs: { low: 10, high: 11 },
      diamonds: null,
    };
  });
  await Promise.all(pages.map((page) => page.reload()));
  for (const page of pages) await expect(hand(page)).toHaveCount(12);
  await check('phone-trix');
  // The most there is to say about a deal.
  await editMatch<State>(link, (state) => {
    state.contracts = ['king', 'queens', 'diamonds'];
  });
  await Promise.all(pages.map((page) => page.reload()));
  for (const page of pages) await expect(hand(page)).toHaveCount(12);
  await check('phone-three');
});
