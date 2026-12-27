import { expect, test } from '@playwright/test';
import { followEmail, press, signUp } from './players.ts';

test('a player confirms their email, then replaces a forgotten password', async ({ browser }) => {
  const { page, email } = await signUp(browser, 'Ana', '/games/tic-tac-toe');
  // The link brought them back to the page they came for.
  await expect(page).toHaveURL(/\/games\/tic-tac-toe$/);
  await page.getByRole('link', { name: 'Ana' }).click();
  await press(page, 'Sign out');

  await press(page, 'Forgot your password?');
  await page.getByLabel('Email').fill(email);
  await press(page, 'Email me a link');
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await followEmail(page, email);

  await page.getByLabel('New password').fill('password123456');
  await press(page, 'Save password');
  await expect(page.getByRole('alert')).toContainText('leaked');
  await page.getByLabel('New password').fill('a-brand-new-password');
  await press(page, 'Save password');
  await page.getByRole('link', { name: 'Go to sign in' }).click();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-brand-new-password');
  await press(page, 'Sign in');
  await expect(page.getByRole('link', { name: 'Friends', exact: true })).toBeVisible();
});

test('links that no longer work say so', async ({ page }) => {
  await page.goto('/?error=TOKEN_EXPIRED');
  await expect(page.getByRole('alert')).toContainText('expired');
  await page.goto('/reset-password?error=INVALID_TOKEN');
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
});
