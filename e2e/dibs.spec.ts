import { expect, type Page, test } from '@playwright/test';
import type { State } from '../games/dibs/src/index.ts';
import { card, cards, pile } from '../games/dibs/test/table.ts';
import { editMatch, press, startTable } from './players.ts';

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan'];
const UPRIGHT = { width: 360, height: 640 };
const ON_ITS_SIDE = { width: 740, height: 340 };

/** Cards can cover each other, except for their left side. */
const LEFT = { position: { x: 6, y: 40 } };
const TOP = { position: { x: 30, y: 8 } };

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const heading = (page: Page) => region(page, 'Table').getByRole('status');
const inHand = (page: Page, name: string) =>
  region(page, 'Your cards').getByRole('button', { name, exact: true });
const mine = (page: Page) => region(page, 'Your side');

async function shoot(page: Page, name: string) {
  if (!process.env.SHOTS) return;
  // Cards fly for a moment.
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${process.env.SHOTS}/dibs-${name}.png` });
}

/** Ana is on turn, in the middle of a match. Everything is in the order of the names. */
function middle(state: State) {
  Object.assign(state, {
    turn: 0,
    playsLeft: 3,
    pending: null,
    hands: [
      cards('Boat house', 'Swipe', 'Any colour rent', 'Double rent', 'Fresh cards', '4 money'),
      cards('No way', 'Bus', '1 money', 'Pay up'),
      cards('Tram', '2 money', 'Party', 'Takeover', 'Cinema', 'Swap'),
      cards('Ferry', 'Laundry'),
    ],
    banks: [
      cards('5 money', '3 money', '2 money'),
      cards('10 money', '4 money'),
      cards('3 money', '1 money'),
      cards('5 money', '2 money', '1 money'),
    ],
    piles: [
      [
        pile('yellow', ['Flower shop', 'Book shop', 'Show time or Market wild'], {
          terrace: card('Terrace'),
        }),
        pile('green', ['Tree house', 'Mini golf']),
        pile('pink', ['Arcade']),
      ],
      [pile('orange', ['Taco truck', 'Noodle bar', 'Pizza place']), pile('red', ['Comedy club'])],
      [pile('black', ['Cable car', 'Beach or Transit wild']), pile('mint', ['Wi-Fi'])],
      [pile('blue', ['Rooftop pool', 'Penthouse']), pile('brown', ['Donut shop'])],
    ],
  } satisfies Partial<State>);
}

/** Seats are random, so this moves what everyone has to where they sit. */
async function setUp(pages: Page[], link: string, change = middle) {
  const seats: number[] = [];
  for (const page of pages) {
    const spot = await region(page, 'Your cards').getAttribute('data-spot');
    seats.push(Number(spot?.replace('hand-', '')));
  }
  await editMatch<State>(link, (state) => {
    change(state);
    for (const key of ['hands', 'banks', 'piles'] as const) {
      const inOrder = state[key];
      const bySeat = pages.map((_, seat) => inOrder[seats.indexOf(seat)]);
      Object.assign(state, { [key]: bySeat });
    }
    state.turn = seats[0] as number;
  });
  await Promise.all(pages.map((page) => page.reload()));
  await expect(inHand(pages[0] as Page, 'Boat house')).toBeVisible();
}

test('a turn: placing, taking, charging rent, paying and refusing', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'dibs', NAMES);
  const [ana, ben, cleo, dan] = pages as [Page, Page, Page, Page];
  await setUp(pages, link);
  await expect(heading(ana)).toHaveText('Your turn');
  await expect(heading(ben)).toHaveText('Waiting for Ana');
  await shoot(ana, 'turn');

  // A place goes where its light shows, here in the third place of the Park.
  await inHand(ana, 'Boat house').click();
  await mine(ana).getByRole('button', { name: 'Mini golf in Park' }).click();
  await expect(mine(ana).getByRole('region', { name: 'Park, 3 of 3, rent 7' })).toBeVisible();
  await expect(region(ben, 'Ana').getByRole('button', { name: /^Park, 3 of 3/ })).toBeVisible();

  // Someone's places can be looked at, and are chosen from when there is more than one.
  await inHand(ana, 'Swipe').click();
  await expect(heading(ana)).toHaveText('Choose a place to take');
  await shoot(ana, 'swipe');
  await region(ana, 'Cleo')
    .getByRole('button', { name: /^Transit/ })
    .click();
  await shoot(ana, 'swipe-pile');
  await press(ana, 'Take Beach or Transit wild');
  await expect(heading(ana)).toHaveText('Waiting for Cleo');
  await expect(heading(cleo)).toHaveText('Ana wants your Beach or Transit wild');
  await expect(cleo.getByRole('button', { name: 'Play No way' })).toHaveCount(0);
  await press(cleo, 'Accept');
  await expect(mine(ana).getByRole('region', { name: /^(Beach|Transit), 1 of/ })).toBeVisible();

  // The wild can be moved for free.
  await mine(ana)
    .getByRole('button', { name: /^Beach or Transit wild/ })
    .click();
  await region(ana, 'Table')
    .getByRole('button', { name: /0\/\d$/ })
    .click();
  await expect(ana.getByText('1 play left')).toBeVisible();

  await inHand(ana, 'Any colour rent').click();
  await region(ana, 'Table').getByRole('button', { name: 'Market: 9' }).click();
  await shoot(ana, 'rent');
  await press(ana, 'Ben pays 9');
  await expect(heading(ben)).toHaveText('Ana wants 9 for Market');
  await expect(ben.getByRole('button', { name: 'Pay 10' })).toBeEnabled();
  await shoot(ben, 'pay');
  // Ben can pay with something else, as long as it is enough.
  await mine(ben).getByRole('button', { name: '10 money in the bank' }).click();
  await expect(ben.getByRole('button', { name: 'Pay 0' })).toBeDisabled();
  await mine(ben).getByRole('button', { name: '4 money in the bank' }).click(LEFT);
  await mine(ben).getByRole('button', { name: 'Comedy club in Show time' }).click();
  await mine(ben).getByRole('button', { name: 'Taco truck in Food street' }).click(TOP);
  await expect(ben.getByRole('button', { name: 'Pay 9' })).toBeEnabled();
  await press(ben, 'Play No way');
  await expect(heading(ana)).toHaveText('Ben said No way');
  await shoot(ana, 'no-way');
  await press(ana, 'Let it go');
  await expect(heading(ana)).toHaveText('Your turn');
  await expect(ana.getByText('0 plays left')).toBeVisible();
  await press(ana, 'End turn');
  await expect(heading(ana)).toHaveText(/^Waiting for /);
  await expect(heading(dan)).toHaveText(/^(Your turn|Waiting for (Ben|Cleo))$/);
});

test('giving up cards over the limit, doubling the rent, and winning', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'dibs', ['Ana', 'Ben', 'Cleo']);
  const [ana, ben, cleo] = pages as [Page, Page, Page];
  const three = (state: State) => {
    middle(state);
    for (const sides of [state.hands, state.banks, state.piles]) sides.length = 3;
    state.piles[0]?.push(pile('blue', ['Penthouse']));
    (state.hands[0] as number[]).push(card('Rooftop pool'), card('1 money'), card('1 money', 1));
  };
  await setUp(pages, link, three);
  await press(ana, 'End turn');
  await expect(heading(ana)).toHaveText('Choose 2 cards to give up');
  for (const button of await inHand(ana, '1 money').all()) await button.click();
  await shoot(ana, 'discard');
  await expect(ana.getByRole('button', { name: 'Give up and end turn' })).toBeEnabled();
  await press(ana, 'Back');

  await inHand(ana, 'Any colour rent').click();
  await press(ana, 'Double it');
  await region(ana, 'Table').getByRole('button', { name: 'Market: 18' }).click();
  await press(ana, 'Cleo pays 18');
  await press(cleo, 'Pay 12');
  await expect(ana.getByText('1 play left')).toBeVisible();

  await inHand(ana, 'Rooftop pool').click();
  await press(ana, 'Place it in Skyline');
  await expect(mine(ana).getByRole('region', { name: 'Skyline, 2 of 2, rent 8' })).toBeVisible();
  // With one more play, that makes three.
  await editMatch<State>(link, (state) => {
    state.playsLeft = 1;
  });
  await ana.reload();
  await inHand(ana, 'Boat house').click();
  await press(ana, 'Place it in Park');
  for (const page of [ana, ben]) {
    const result = page.getByRole('dialog');
    await expect(result.getByRole('heading')).toHaveText(page === ana ? 'You won!' : 'Ana won');
    await expect(result.getByRole('row', { name: /^Ana 3 12/ })).toBeVisible();
  }
  await shoot(ana, 'won');
});

test('on a phone, Dibs fits the screen', async ({ browser }) => {
  const { pages, link } = await startTable(browser, 'dibs', NAMES);
  const [ana, ben] = pages as [Page, Page];
  const check = async (page: Page, name: string) => {
    for (const size of [UPRIGHT, { width: 390, height: 760 }, ON_ITS_SIDE]) {
      await page.setViewportSize(size);
      await shoot(page, `${name}-${size.width}`);
      const extra = await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        const board = document.querySelector('.dibs') as Element;
        return [
          scrollWidth - window.innerWidth,
          scrollHeight - window.innerHeight,
          board.scrollWidth - board.clientWidth,
          board.scrollHeight - board.clientHeight,
        ];
      });
      expect(extra, `${name} at ${size.width}`).toEqual([0, 0, 0, 0]);
      await expect(region(page, 'Your cards').getByRole('button').first()).toBeInViewport();
    }
  };
  // On a phone, the log starts closed.
  for (const page of pages) await page.setViewportSize(UPRIGHT);
  await setUp(pages, link);
  await check(ana, 'phone-turn');
  await inHand(ana, 'Any colour rent').click(LEFT);
  await check(ana, 'phone-rent');
  await region(ana, 'Table').getByRole('button', { name: 'Market: 9' }).click();
  await press(ana, 'Ben pays 9');
  await expect(heading(ben)).toHaveText('Ana wants 9 for Market');
  await check(ben, 'phone-pay');
  for (const size of [
    { width: 1024, height: 600 },
    { width: 1366, height: 650 },
  ]) {
    await ana.setViewportSize(size);
    await ben.setViewportSize(size);
    await shoot(ana, `small-${size.width}`);
    await shoot(ben, `small-pay-${size.width}`);
  }
});
