import { test, expect } from './helpers/fixtures';

test('leave page renders heading', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Leave Management' })).toBeVisible();
});
