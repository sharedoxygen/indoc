import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';

for (const role of ['Admin', 'Viewer']) {
  test(`Dashboard shows ${role} metrics and responsive navigation`, async ({ page, loginPage, dashboardPage, navigation }) => {
    const analyticsRequests: string[] = [];
    const responses: Record<string, unknown> = {
      '/auth/login': { access_token: randomUUID(), refresh_token: randomUUID() },
      '/auth/me': { id: 1, role, email: 'user@example.test', full_name: 'Test User' },
      '/auth/logout': {},
      '/files/list': { documents: [{ id: 1, status: 'indexed', file_type: 'pdf', file_size: 4096 }] },
      '/analytics/summary': { totals: { documents: 4, events: { views: 18, uploads: 4, searches: 3 } } },
      '/analytics/processing': { status_counts: { indexed: 3, failed: 1 } },
      '/analytics/storage': { by_type: [{ file_type: 'pdf', bytes: 8192 }] },
      '/analytics/timeseries': { uploads: [], searches: [], views: [] },
    };
    await page.route('**/api/v1/**', route => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      if (path.startsWith('/analytics/')) analyticsRequests.push(path);
      return route.fulfill({ json: responses[path] });
    });

    await loginPage.goto();
    await loginPage.login('user@example.test', randomUUID());
    await dashboardPage.expectToBeVisible();
    await expect(dashboardPage.documentsLink).toHaveAttribute('href', '/documents');
    await expect(dashboardPage.chatLink).toHaveAttribute('href', '/chat');
    if (role === 'Admin') {
      await expect(page.getByText('25.0%', { exact: true })).toBeVisible();
      await expect(page.getByText('8.0 KB', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Workspace totals' })).toBeVisible();
    } else {
      await expect(page.getByText('4.0 KB', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Workspace totals' })).toHaveCount(0);
      expect(analyticsRequests).toEqual([]);
    }

    await page.setViewportSize({ width: 320, height: 640 });
    await page.getByRole('button', { name: 'Open drawer' }).click();
    const drawer = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(drawer.getByRole('link', { name: 'Shared Oxygen' })).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await navigation.logout();
    await loginPage.expectToBeVisible();
  });
}
