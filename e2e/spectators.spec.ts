import { expect, type Page, test } from '@playwright/test';
import { press, signUp, startTable } from './players.ts';

const UPRIGHT = { width: 360, height: 600 };
const ON_ITS_SIDE = { width: 740, height: 340 };

async function shoot(page: Page, name: string) {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/watch-${name}.png` });
}

for (const [gameId, names] of [
  ['sheep-for-brick', ['Ana', 'Ben', 'Cleo']],
  ['dibs', ['Ana', 'Ben', 'Cleo']],
  ['trix', ['Ana', 'Ben', 'Cleo', 'Dan']],
] as const) {
  test(`someone with the link watches ${gameId} without any cards`, async ({ browser }) => {
    const { pages, link } = await startTable(browser, gameId, [...names]);
    const host = pages[0] as Page;
    const { page: eve } = await signUp(browser, 'Eve', link);
    await expect(eve.getByRole('button', { name: 'Match in progress' })).toBeDisabled();
    await press(eve, 'Watch');
    await expect(eve.getByText('Watching', { exact: true })).toBeVisible();
    await expect(eve.getByRole('status')).toHaveText(/^Waiting for /);
    await expect(eve.getByRole('region', { name: 'Your cards' })).toHaveCount(0);
    for (const name of names)
      await expect(eve.getByText(new RegExp(`^${name}`)).first()).toBeVisible();
    await shoot(eve, gameId);
    for (const size of [UPRIGHT, ON_ITS_SIDE]) {
      await eve.setViewportSize(size);
      await shoot(eve, `${gameId}-${size.width}`);
      const extra = await eve.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        return [scrollWidth - window.innerWidth, scrollHeight - window.innerHeight];
      });
      expect(extra, `at ${size.width}`).toEqual([0, 0]);
    }

    // The players can see it, and the host can stop it.
    await host.getByRole('button', { name: /^Players .* 1 watching$/ }).click();
    await expect(host.getByRole('region', { name: 'Watching' })).toContainText('Eve');
    await shoot(host, `${gameId}-host`);
    await host.getByLabel('People with the link can watch').click();
    await expect(eve.getByRole('heading', { name: "You can't watch this room" })).toBeVisible();
  });
}

test('someone watching follows the moves, and takes a free seat afterwards', async ({
  browser,
}) => {
  const { pages, link } = await startTable(browser, 'tic-tac-toe', ['Ana', 'Ben']);
  const [ana, ben] = pages as [Page, Page];
  const { page: eve } = await signUp(browser, 'Eve', link);
  await press(eve, 'Watch');
  await expect(eve.getByText(/^(Ana is X\. Ben is O|Ben is X\. Ana is O)\.$/)).toBeVisible();
  await shoot(eve, 'tic-tac-toe');
  ben.on('dialog', (dialog) => dialog.accept());
  await ben.getByRole('button', { name: /^Players/ }).click();
  await press(ben, 'Leave room');
  await expect(eve.getByRole('status')).toHaveText('Match ended: Ben left');
  await press(eve, 'Join room');
  await expect(ana.getByRole('button', { name: /^Players 2\/2/ })).toBeVisible();
  await expect(eve.getByText('Watching', { exact: true })).toHaveCount(0);
});
