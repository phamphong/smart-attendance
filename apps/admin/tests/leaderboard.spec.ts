import { test, expect } from './helpers/fixtures';

test('leaderboard page renders heading and branch rankings tab', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Leaderboard' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Leaderboard' })).toBeVisible();
  await expect(page.getByText('Branch Rankings')).toBeVisible();
  await expect(page.getByText('System Rankings')).toBeVisible();
});

test('leaderboard shows Alice when a branch is selected', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Leaderboard' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Leaderboard' })).toBeVisible();
  // On the leaderboard page, there are two selects: period (first) and branch (second)
  // Select HQ branch from the second select
  await page.locator('select').nth(1).selectOption('branch-1');
  await expect(page.getByRole('cell', { name: 'Alice' }).first()).toBeVisible({ timeout: 8_000 });
});
