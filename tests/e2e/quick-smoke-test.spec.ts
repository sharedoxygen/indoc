/**
 * Quick Smoke Test for inDoc
 *
 * A faster test that validates critical paths only.
 * Run this for quick validation before full E2E suite.
 */

import { test, expect } from './fixtures';

test.describe('inDoc Smoke Test - Critical Paths', () => {
  test.setTimeout(60000); // 1 minute

  test('Critical Features Smoke Test', async ({ page, loginPage }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/(login|dashboard)/);
    await loginPage.goto();
    await loginPage.expectToBeVisible();
    await expect(page).toHaveTitle(/inDoc by Shared Oxygen/);
    const brand = page.getByRole('link', { name: 'Shared Oxygen' });
    await expect(brand).toBeVisible();
    await expect.poll(() => brand.locator('img').evaluate(
      img => img instanceof HTMLImageElement && img.naturalWidth > 0,
    )).toBe(true);
    await expect(page.getByRole('main').getByText('inDoc', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');

    await page.setViewportSize({ width: 320, height: 640 });
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(brand).toBeVisible();
    await expect(loginPage.loginButton).toBeInViewport();
    await loginPage.registerLink.click();
    await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Role' })).toHaveValue('Viewer');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('API Health Check', async ({ apiHelper }) => {
    await test.step('Backend API is healthy', async () => {
      const isHealthy = await apiHelper.checkHealth();
      expect(isHealthy).toBeTruthy();
      console.log('✅ Backend API is healthy');
    });
  });
});
