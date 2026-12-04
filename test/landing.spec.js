import { expect, test } from '@playwright/test';

test('marketing landing page loads and links to workspace', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Record the conversation/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open workspace' })).toBeVisible();
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: /Welcome back|Create your account/i })).toBeVisible();
});