import { expect, type Page, test } from '@playwright/test';
import type { State } from '../games/moja/src/index.ts';
import { editMatch, openTable, press, startTable } from './players.ts';

const UPRIGHT = { width: 360, height: 600 };
const ON_ITS_SIDE = { width: 740, height: 340 };

/** The whole game is on the screen: only the map and long lists scroll. */
async function expectNoScrolling(page: Page) {
  const extra = await page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    return [scrollWidth - window.innerWidth, scrollHeight - window.innerHeight];
  });
  expect(extra).toEqual([0, 0]);
}

test('on a phone, a match fits the screen and the menu holds the rest', async ({ browser }) => {
  const { pages } = await startTable(browser, 'sheep-for-brick', ['Ana', 'Ben', 'Cleo', 'Dan']);
  for (const page of pages) {
    await page.setViewportSize(UPRIGHT);
    await page.reload();
  }
  // Everyone places twice: in order, and then in reverse.
  for (let turn = 0; turn < 8; turn++) {
    const settlements = (page: Page) =>
      page.getByRole('button', { name: /^Build settlement at .*,.*,/ }).first();
    await expect(async () => {
      const visible = await Promise.all(pages.map((page) => settlements(page).isVisible()));
      expect(visible.filter(Boolean)).toHaveLength(1);
    }).toPass({ intervals: [50] });
    for (const page of pages) {
      if (!(await settlements(page).isVisible())) continue;
      await settlements(page).click();
      await page
        .getByRole('button', { name: /^Build road / })
        .first()
        .click();
      await expect(page.getByRole('button', { name: /^Build road / })).toHaveCount(0);
      break;
    }
  }

  const rolling = pages.map((page) => page.getByRole('button', { name: 'Roll the dice' }));
  await expect(async () => {
    const visible = await Promise.all(rolling.map((button) => button.isVisible()));
    expect(visible).toContain(true);
  }).toPass();
  for (const [i, page] of pages.entries()) {
    if (!(await rolling[i]?.isVisible())) continue;
    for (const size of [UPRIGHT, ON_ITS_SIDE]) {
      await page.setViewportSize(size);
      await expectNoScrolling(page);
      await expect(page.getByRole('button', { name: 'Roll the dice' })).toBeInViewport({
        ratio: 1,
      });
      const map = await page.getByRole('img', { name: 'The island' }).boundingBox();
      expect(map?.width).toBeGreaterThan(300);
    }
  }

  const page = pages[0] as Page;
  await page.setViewportSize(UPRIGHT);
  await expect(page.getByRole('button', { name: 'Log', exact: true })).toBeHidden();
  await press(page, 'Menu');
  await press(page, 'Log');
  await expect(page.getByText('Game log')).toBeVisible();
  await press(page, 'Menu');
  await press(page, 'Rules');
  await expect(page.getByText("The rules can't change during a match.")).toBeVisible();
  // The menu made way for them.
  await expect(page.getByRole('button', { name: 'Log', exact: true })).toBeHidden();
});

test('on a phone, the setup room is not too wide', async ({ browser }) => {
  const { pages } = await openTable(browser, 'sheep-for-brick', ['Ana', 'Ben']);
  const page = pages[0] as Page;
  await page.setViewportSize(UPRIGHT);
  await expect(page.getByRole('heading', { name: 'Game setup' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(UPRIGHT.width);
});

test('on a phone, Moja fits the screen, however many cards someone has', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'moja', ['Ana', 'Ben', 'Cleo']);
  const cards = (page: Page) =>
    page.getByRole('region', { name: 'Your cards' }).getByRole('listitem');
  await expect(cards(pages[0] as Page)).toHaveCount(7);
  await editMatch<State>(link, (state) => {
    for (const hand of state.hands) hand.push(...state.drawPile.splice(-18));
  });
  for (const page of pages) {
    await page.reload();
    await expect(cards(page)).toHaveCount(25);
    for (const size of [UPRIGHT, ON_ITS_SIDE]) {
      await page.setViewportSize(size);
      await expectNoScrolling(page);
      for (const name of [/^Draw a card/, 'Moja!']) {
        await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
      }
      await expect(cards(page).first().getByRole('button')).toBeInViewport({ ratio: 1 });
    }
  }
});
