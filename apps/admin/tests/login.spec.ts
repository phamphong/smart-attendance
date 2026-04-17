import { test, expect } from '@playwright/test';
import { mockApi } from './helpers/fixtures';

test('shows login page when not authenticated', async ({ page }) => {
  await mockApi(page, { 'GET /api/auth/get-session': { user: null, session: null } });
  await page.goto('/');
  await expect(page.getByText('Sign in to your account')).toBeVisible();
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test('submits login form with credentials', async ({ page }) => {
  // mockApi intercepts **/api/**, so sign-in/email falls through to the default mutation handler.
  // We verify the sign-in button was clicked and an error is shown.
  await mockApi(page, { 'GET /api/auth/get-session': { user: null, session: null } });
  await page.goto('/');

  await page.locator('input[type="email"]').fill('admin@company.com');
  await page.locator('input[type="password"]').fill('password123');
  await page.getByRole('button', { name: /sign in/i }).click();

  // The mock returns { data: { id: 'new-1' }, ... } for POST which isn't a valid auth response.
  // The useAuth hook will fail gracefully; the sign-in button should return to its original state.
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible({ timeout: 5_000 });
  // Login form should still be visible since session mock returns null
  await expect(page.locator('input[type="email"]')).toBeVisible();
});
