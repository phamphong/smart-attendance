import { test, expect } from './helpers/fixtures';

test('attendance page renders heading', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Attendance' }).click();
  // Wait for navigation to complete - header updates to 'attendance'
  await expect(page.locator('h1').filter({ hasText: /attendance/i })).toBeVisible({ timeout: 8_000 });
  // Page-level h2 heading
  await expect(page.locator('h2').filter({ hasText: 'Attendance' })).toBeVisible({ timeout: 8_000 });
});
