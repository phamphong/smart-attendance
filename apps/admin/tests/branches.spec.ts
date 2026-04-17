import { test, expect } from './helpers/fixtures';

test('branches page shows HQ and Branch 2', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Branches' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Branches' })).toBeVisible();
  await expect(page.getByText('HQ')).toBeVisible();
  await expect(page.getByText('Branch 2')).toBeVisible();
});
