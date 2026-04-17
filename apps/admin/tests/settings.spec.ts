import { test, expect } from './helpers/fixtures';

test('settings page renders heading and Notification Preferences section', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Settings' })).toBeVisible();
  await expect(page.getByText('Notification Preferences')).toBeVisible();
});
