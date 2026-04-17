import { test, expect } from './helpers/fixtures';

test('employees page shows Alice and Bob', async ({ authedPage: page }) => {
  await page.getByRole('button', { name: 'Employees' }).click();
  await expect(page.locator('h2').filter({ hasText: 'Employees' })).toBeVisible();
  // Use exact text match to avoid matching alice@co.com cell
  await expect(page.getByRole('cell', { name: 'Alice', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Bob', exact: true })).toBeVisible();
});
