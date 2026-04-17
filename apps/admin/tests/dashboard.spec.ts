import { test, expect } from './helpers/fixtures';

test('dashboard shows total employees count from mocked data', async ({ authedPage: page }) => {
  // AppLayout h1 header says "dashboard", DashboardPage h2 says "Admin Dashboard" or similar
  await expect(page.locator('h1').filter({ hasText: 'dashboard' })).toBeVisible();
  // StatCard renders totalEmployees: 20
  await expect(page.getByText('20')).toBeVisible();
});

test('dashboard shows HQ in top branches', async ({ authedPage: page }) => {
  // HQ appears in top branches data (branchName)
  await expect(page.getByText('HQ').first()).toBeVisible();
});
