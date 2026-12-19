import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';

for (const role of ['Admin', 'Viewer']) {
  test(`${role} lands in research, not analytics, on desktop and mobile`, async ({ page, loginPage, dashboardPage, navigation }) => {
    const analyticsRequests: string[] = [];
    const responses: Record<string, unknown> = {
      '/auth/login': { access_token: randomUUID(), refresh_token: randomUUID() },
      '/auth/me': { id: 1, role, email: 'user@example.test', full_name: 'Test User' },
      '/auth/logout': {},
      '/files/list': { total: 1, documents: [{ id: 1, uuid: 'file-one', filename: 'Agreement.pdf', status: 'indexed', file_type: 'pdf', file_size: 4096 }] },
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
    await expect(page.getByRole('textbox', { name: 'Research objective' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Agreement.pdf/ })).toHaveAttribute('href', '/document/file-one');
    await expect(page.getByRole('meter', { name: 'Library readiness' })).toHaveAttribute('aria-valuetext', '1 of 1 documents (100.0%)');
    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(3);
    await expect(page.getByText(/Workspace totals|Storage by file type|User activity|Monitoring|System Logs|Search Inspector|Administration|Identity/)).toHaveCount(0);
    expect(analyticsRequests).toEqual([]);
    const headerLinks = page.getByRole('banner').getByRole('link');
    for (const [index, name] of ['Shared Oxygen', 'inDoc home'].entries()) {
      const brand = headerLinks.nth(index);
      await expect(brand).toHaveAccessibleName(name);
      await expect(brand).toBeVisible();
      await expect.poll(() => brand.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
    await navigation.userMenuButton.click();
    const admin = page.getByRole('menuitem', { name: 'Administration' });
    if (role === 'Admin') {
      await admin.click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByText('25.0%', { exact: true })).toBeVisible();
      await expect(page.getByText('8.0 KB', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Workspace totals' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Monitoring' })).toBeVisible();
      await page.getByRole('button', { name: 'Collapse sidebar' }).click();
      await page.getByRole('link', { name: 'Back to workspace' }).click();
      await dashboardPage.expectToBeVisible();
      await expect(dashboardPage.chatLink).toHaveText('Research Desk');
      await expect(page.getByRole('link', { name: 'Monitoring' })).toHaveCount(0);
    } else {
      await expect(admin).toHaveCount(0);
      await page.keyboard.press('Escape');
    }

    await page.setViewportSize({ width: 320, height: 640 });
    await expect(headerLinks.first()).toHaveAccessibleName('Shared Oxygen');
    await expect(headerLinks.nth(1)).toHaveAccessibleName('inDoc home');
    await expect(page.getByRole('button', { name: 'Continue to Research Desk' })).toBeInViewport();
    await page.getByRole('button', { name: 'Open drawer' }).click();
    const drawer = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(drawer.getByRole('link', { name: 'Shared Oxygen' })).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (role === 'Admin') {
      await navigation.userMenuButton.click();
      await admin.click();
      await page.getByRole('button', { name: 'Open drawer' }).click();
      await expect(drawer.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: 'Back to workspace' }).click();
      await dashboardPage.expectToBeVisible();
    }
    await navigation.logout();
    await loginPage.expectToBeVisible();
  });
}
