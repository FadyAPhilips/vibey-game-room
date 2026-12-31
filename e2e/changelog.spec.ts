import { expect, test } from '@playwright/test';
import { releases, version } from '../apps/web/src/changelog.ts';
import { signUp } from './players.ts';

test('the home page shows the version and opens the changelog', async ({ browser }) => {
  const { page } = await signUp(browser, 'Ana', '/');
  await expect(page.getByText(`Version ${version}`)).toBeVisible();
  await page.getByRole('link', { name: 'Changelog' }).click();
  await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeInViewport();
  await expect(page.getByRole('article')).toHaveCount(releases.length);
  await expect(page.getByRole('article').first()).toContainText(releases[0].title);
});
