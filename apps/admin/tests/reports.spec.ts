import { test, expect } from './helpers/fixtures';

test('reports page renders heading and tabs', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Reports' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Reports' })).toBeVisible();
  // Tab buttons have exact names: "Generate", "Schedules", "History"
  await expect(page.getByRole('button', { name: 'Generate', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Schedules', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'History', exact: true })).toBeVisible();
});
