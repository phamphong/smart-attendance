import { test, expect } from './helpers/fixtures';

test('special days page renders heading and add button', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Special Days' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Special Days' })).toBeVisible();
  await expect(page.getByRole('button', { name: /add special day/i })).toBeVisible();
});
