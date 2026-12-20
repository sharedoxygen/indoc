
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const uuid = '185a056a-73b4-4bd1-9a19-566670597f0c';
const document = { id: 2, uuid, filename: 'Renewals.pdf', file_type: 'pdf', file_size: 2048, status: 'indexed', created_at: '2026-04-12T09:00:00Z' };
const internal = '/private/runtime/diagnostics';

async function workspace(page: Page, role: string) {
  const requests: string[] = [];
  const responses: Record<string, unknown> = {
    '/auth/me': { id: 1, role, full_name: 'Test User', email: 'test@example.test' },
    '/files/list': { documents: [document], total: 1 },
    '/analytics/summary': { totals: { events: { views: 5 } } },
    '/analytics/processing': { status_counts: { indexed: 1 } },
    '/analytics/storage': { by_type: [{ file_type: 'pdf', bytes: 2048 }] },
    '/analytics/timeseries': { uploads: [], views: [], searches: [] },
    '/settings/admin': { storage: { storage_path: internal } },
    '/settings/health/dependencies': { dependencies: { database: 'healthy', search: `unhealthy: ${internal}`, cache: 'unknown' } },
  };
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.slice('/api/v1'.length);
    requests.push(path);
    return route.fulfill({ json: responses[path] ?? {} });
  });
  // The test browser uses mocked /auth/me; no real login or backend is involved.
  await page.addInitScript(() => {
    localStorage.setItem('token', `test.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.test`);
  });
  return requests;
}

for (const role of ['Viewer', 'Manager']) {
  test(`${role} cannot bulk delete research sources`, async ({ page }) => {
    await workspace(page, role);
    await page.goto('/chat');
    await expect(page.getByRole('checkbox', { name: document.filename })).toBeChecked();
    await expect(page.getByRole('button', { name: /Delete selected/ })).toHaveCount(0);
  });

  test(`${role} cannot open or request administrative diagnostics`, async ({ page }) => {
    const requests = await workspace(page, role);
    for (const path of ['/admin', '/settings', '/monitoring', '/logs', '/search-inspector']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole('heading', { name: 'Recent documents' })).toBeVisible();
      await expect(page.getByRole('navigation').getByRole('link', { name: /Monitoring|Settings|System Logs|Search Inspector/ })).toHaveCount(0);
    }
    expect(requests.every(path => path === '/auth/me' || path === '/files/list')).toBe(true);
    const profile = page.getByRole('button', { name: 'Profile menu' });
    await profile.click();
    if (role === 'Manager') {
      await page.getByRole('menuitem', { name: 'Governance' }).click();
      await expect(page.getByRole('link', { name: 'Identity' })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('link', { name: 'Team' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Monitoring' })).toHaveCount(0);
      await page.getByRole('link', { name: 'Back to workspace' }).click();
      await profile.click();
    }
    await page.getByRole('menuitem', { name: 'Compact navigation' }).click();
    await page.reload();
    await profile.click();
    await expect(page.getByRole('menuitem', { name: 'Expand navigation' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('navigation').getByRole('link', { name: 'Documents' }).click();
    await expect(page.getByRole('heading', { name: 'Documents', exact: true })).toBeVisible();
    await expect(page.getByText(document.filename).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Ownership' })).toHaveCount(role === 'Manager' ? 1 : 0);
    await page.getByRole('button', { name: 'View details for Renewals.pdf' }).click();
    await expect(page.getByRole('dialog', { name: 'Document details' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close document details' }).click();
    await profile.click();
    await page.getByRole('menuitem', { name: 'Expand navigation' }).click();
    await expect(page.getByRole('link', { name: 'Shared Oxygen' })).toBeVisible();
  });
}

test('shared document actions use authenticated files and hide internal details', async ({ page }) => {
  const requests = await workspace(page, 'Viewer');
  const file = { ...document, can_edit: false, folder_path: 'Contracts', error_message: internal, storage_path: internal };
  await page.route('**/api/v1/files/list?*', route => route.fulfill({ json: { documents: [file], total: 1 } }));
  await page.route(`**/api/v1/files/${uuid}`, route => route.fulfill({ json: file }));
  await page.route(`**/api/v1/files/preview/${uuid}`, route => route.fulfill({ status: 500, json: { detail: internal } }));
  const downloads: string[] = [];
  await page.route(`**/api/v1/files/download/${uuid}`, route => {
    downloads.push(route.request().headers().authorization);
    return route.fulfill({ contentType: 'application/pdf', body: 'mock file' });
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async (url: string) => sessionStorage.setItem('copied', url) },
  }));
  await page.goto('/documents?tab=ownership');
  await expect(page.getByRole('tab', { name: 'Browse' })).toHaveAttribute('aria-selected', 'true');
  expect(requests).not.toContain('/ownership/stats');
  await expect(page.getByRole('button', { name: 'Remove Contracts from inDoc' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open folder Contracts' }).click();
  await page.getByRole('button', { name: 'View details for Renewals.pdf' }).click();
  const drawer = page.getByRole('dialog', { name: 'Document details' });
  await expect(drawer).toContainText('Ready for search');
  await expect(drawer).toContainText('Contracts');
  await expect(drawer).not.toContainText(uuid);
  await expect(drawer).not.toContainText(internal);
  await expect(drawer.getByRole('button', { name: /Edit|Delete/ })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Copy link' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(`${new URL(page.url()).origin}/document/${uuid}`);
  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      drawer.getByRole('button', { name: 'Download' }).click(),
    ]);
    expect(file.suggestedFilename()).toBe('Renewals.pdf');
    expect(downloads.at(-1)).toBe(`Bearer ${await page.evaluate(() => localStorage.getItem('token'))}`);
  };
  await download();
  await drawer.getByRole('link', { name: 'Open document' }).click();
  await expect(page.getByRole('heading', { name: document.filename })).toBeVisible();
  await expect(page.getByText(/Preview unavailable/)).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(internal);
  await expect(page.getByRole('main')).not.toContainText(uuid);
  await expect(page.getByRole('button', { name: /Edit|Delete/ })).toHaveCount(0);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: 'Choose documents' })).toBeVisible();
  const selection = page.getByRole('checkbox', { name: document.filename });
  await selection.uncheck();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await download();
  expect(downloads).toHaveLength(2);
  await drawer.getByRole('button', { name: 'Close document details' }).click();
  await expect(selection).toBeVisible();
  await expect(selection).not.toBeChecked();
});

test('list edits refresh in place and admin deletion requires confirmation', async ({ page }) => {
  await workspace(page, 'Admin');
  const file = { ...document, can_edit: true, title: 'Original title' };
  let removed = false;
  await page.route('**/api/v1/files/list?*', route => route.fulfill({ json: { documents: removed ? [] : [file] } }));
  await page.route(`**/api/v1/files/${uuid}`, route => {
    const request = route.request();
    if (request.method() === 'PUT') file.title = request.postDataJSON().title;
    if (request.method() === 'DELETE') removed = true;
    return route.fulfill({ json: file });
  });
  await page.goto('/documents');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByText('Original title').click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Renewal decisions');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.getByRole('table').getByText('Renewal decisions').click();
  const drawer = page.getByRole('dialog', { name: 'Document details' });
  const confirmation = page.getByRole('dialog', { name: 'Delete document?' });
  await drawer.getByRole('button', { name: 'Delete' }).click();
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  expect(removed).toBe(false);
  await drawer.getByRole('button', { name: 'Delete' }).click();
  await confirmation.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No matching documents')).toBeVisible();
  expect(removed).toBe(true);
});

test('research bulk delete submits all 42 checked documents once and refreshes the empty desk', async ({ page }) => {
  await workspace(page, 'Admin');
  const files = Array.from({ length: 42 }, (_, id) => ({ ...document, id, uuid: crypto.randomUUID(), filename: `Report ${id}.pdf` }));
  let deleted = false;
  const requests: string[][] = [];
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route('**/api/v1/files/list?*', route => route.fulfill({ json: { documents: deleted ? [] : files } }));
  await page.route('**/api/v1/files/bulk-action?action=delete', async route => {
    requests.push(route.request().postDataJSON());
    await pending;
    deleted = true;
    await route.fulfill({ json: { deleted: files.map(file => file.uuid) } });
  });
  await page.goto('/chat');
  await page.getByRole('textbox', { name: 'Research objective' }).fill('Review deadlines');
  await page.getByRole('button', { name: 'Delete selected (42)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 42 documents?' });
  await expect(dialog.getByRole('listitem')).toHaveCount(42);
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  finish();
  await expect(page.getByText('42 documents deleted')).toBeVisible();
  await expect(page.getByText('No documents are ready for research yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create brief' })).toBeDisabled();
  expect(requests).toEqual([files.map(file => file.uuid)]);
});

test('research bulk delete confirms only checked results and retains failed and hidden selections', async ({ page }) => {
  await workspace(page, 'Admin');
  const failed = { ...document, id: 3, uuid: '12382e19-f5da-4fc5-ba62-09a80a847947', filename: 'Renewal terms.pdf' };
  const unchecked = { ...document, id: 4, uuid: '8fb3fb44-f1ab-4627-86cd-b6c1a6964a28', filename: 'Renewal draft.pdf' };
  const hidden = { ...document, id: 5, uuid: '1335d439-b187-4a94-ace9-1c841a60ae36', filename: 'Budget.pdf' };
  let files = [document, failed, unchecked, hidden];
  const batches: string[][] = [];
  await page.route('**/api/v1/files/list?*', route => {
    const search = new URL(route.request().url()).searchParams.get('search') || '';
    const documents = files.filter(file => file.filename.includes(search));
    return route.fulfill({ json: { documents, total: documents.length } });
  });
  await page.route('**/api/v1/files/bulk-action?action=delete', route => {
    const request = route.request();
    if (request.method() !== 'POST' || !request.headers().authorization) return route.fulfill({ status: 403 });
    batches.push(request.postDataJSON());
    const deleted = batches.length === 1 ? [uuid] : [failed.uuid];
    files = files.filter(file => !deleted.includes(file.uuid));
    return route.fulfill({ json: { deleted } });
  });
  await page.goto('/chat');
  const remove = page.getByRole('button', { name: /Delete selected/ });
  await expect(remove).toHaveText('Delete selected (4)');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(remove).toBeDisabled();
  await page.getByRole('button', { name: 'Select all' }).click();
  await page.getByRole('checkbox', { name: unchecked.filename }).uncheck();
  const search = page.getByRole('searchbox', { name: 'Search documents' });
  await search.fill('Renewal');
  await expect(remove).toHaveText('Delete selected here (2)');
  await remove.click();
  const confirm = page.getByRole('dialog', { name: 'Delete 2 documents?' });
  await expect(confirm).toContainText('cannot be undone');
  await expect(confirm.getByRole('listitem')).toHaveText([document.filename, failed.filename]);
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  expect(batches).toHaveLength(0);
  await remove.click();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Deleted 1 of 2 documents. 1 failed.')).toBeVisible();
  expect(batches).toEqual([[uuid, failed.uuid]]);
  await expect(page.getByRole('checkbox', { name: document.filename })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: failed.filename })).toBeChecked();
  await expect(remove).toHaveText('Delete selected here (1)');
  await remove.click();
  await page.getByRole('dialog', { name: 'Delete 1 document?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(remove).toBeDisabled();
  await search.clear();
  await expect(page.getByText('1 selected · 2 shown')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: hidden.filename })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: unchecked.filename })).not.toBeChecked();
  expect(batches).toEqual([[uuid, failed.uuid], [failed.uuid]]);
});

test('cancelling the mobile scope editor preserves other selections but not deleted documents', async ({ page }) => {
  await workspace(page, 'Admin');
  await page.setViewportSize({ width: 375, height: 812 });
  const other = { ...document, id: 3, uuid: '12382e19-f5da-4fc5-ba62-09a80a847947', filename: 'Keep.pdf' };
  await page.addInitScript(documentIds => {
    sessionStorage.setItem('indoc.research.desk', JSON.stringify({
      version: 1, owner: '1:Admin', documentIds, scopeMode: 'custom',
      priorRuns: [{ id: '1', goal: 'Review', answer: 'Done', steps: 1, at: '2026-01-05T12:00:00Z' }],
    }));
  }, [uuid, other.uuid]);
  let attempts = 0;
  await page.route('**/api/v1/files/list?*', route => route.fulfill({ json: { documents: attempts < 2 ? [document, other] : [other] } }));
  await page.route('**/api/v1/files/bulk-action?action=delete', route => {
    attempts++;
    return attempts === 1 ? route.fulfill({ status: 500, json: { detail: internal } }) : route.fulfill({ json: { deleted: [uuid] } });
  });
  await page.goto('/chat');
  await page.getByRole('button', { name: '2 documents selected' }).click();
  await page.getByRole('checkbox', { name: other.filename }).uncheck();
  const remove = async () => {
    await page.getByRole('button', { name: 'Delete selected (1)' }).click();
    await page.getByRole('dialog', { name: 'Delete 1 document?' }).getByRole('button', { name: 'Delete' }).click();
  };
  await remove();
  await expect(page.getByText(/Could not confirm deletion/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(internal);
  await expect(page.getByRole('checkbox', { name: document.filename })).toBeChecked();
  await remove();
  await expect(page.getByRole('button', { name: 'Use selected (0)' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: '1 document selected' }).click();
  await expect(page.getByRole('checkbox', { name: other.filename })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: document.filename })).toHaveCount(0);
});

test('failed uploads show a recovery action, not server paths or fabricated progress', async ({ page }) => {
  await workspace(page, 'Uploader');
  await page.route('**/api/v1/files/upload**', route => route.fulfill({ status: 500, json: { detail: internal } }));
  await page.goto('/documents?tab=work');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'Renewals.pdf', mimeType: 'application/pdf', buffer: Buffer.from('mock file'),
  });
  const dialog = page.getByRole('dialog', { name: /Upload and processing/ });
  await expect(dialog.getByText('Upload issue')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Retry' })).toBeEnabled();
  await expect(dialog.getByRole('meter')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(internal);
});

test('admin log stream authenticates on the same origin and stops when denied', async ({ page }) => {
  await workspace(page, 'Admin');
  await page.route('**/api/v1/logs/available', route => route.fulfill({ json: ['backend'] }));
  await page.route('**/api/v1/logs/view/**', route => route.fulfill({ json: { logs: [] } }));
  await page.route('**/api/v1/logs/stats/**', route => route.fulfill({ json: { total_lines: 0 } }));
  let auth: unknown;
  let socketUrl: string | undefined;
  await page.routeWebSocket('**/api/v1/logs/ws/tail/**', ws => {
    socketUrl = ws.url();
    ws.onMessage(message => {
      auth = JSON.parse(String(message));
      void ws.close({ code: 1008, reason: 'Administrator access required' });
    });
  });
  await page.goto('/logs');
  await expect(page.getByText('backend', { exact: true }).first()).toBeVisible();
  const start = page.getByRole('button', { name: 'Real-time' });
  await start.click();
  await expect.poll(() => auth).toEqual({ type: 'auth', token: `Bearer ${await page.evaluate(() => localStorage.getItem('token'))}` });
  expect(socketUrl).toBe(`${new URL(page.url()).origin.replace(/^http/, 'ws')}/api/v1/logs/ws/tail/backend`);
  await expect(start).toBeVisible();
});

test('admin connection paths load only on demand; dependency status is not a score', async ({ page }) => {
  const requests = await workspace(page, 'Admin');
  await page.goto('/settings');
  await expect(page.getByText('1 of 3 healthy')).toBeVisible();
  await expect(page.getByText('Unknown', { exact: true })).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(0);
  expect(requests).not.toContain('/settings/admin');
  await expect(page.getByText(internal)).toHaveCount(0);
  await page.getByRole('button', { name: 'Show details' }).click();
  await expect(page.getByText(internal)).toBeVisible();
  await page.getByRole('button', { name: 'Hide details' }).click();
  await expect(page.getByText(internal)).toHaveCount(0);
});

test('monitoring preserves zero, gaps, scale, stale and denied states', async ({ page }) => {
  await workspace(page, 'Admin');
  let status = 200;
  let gauges: Record<string, number | null> = { cpu_pct: 0, memory_pct: null, request_rate_rps: 0, latency_avg_ms: 145, latency_p95_ms: null };
  await page.route('**/api/v1/monitoring/snapshot', route => route.fulfill({ status, json: {
    generated_at: new Date().toISOString(), overall: 'healthy', gauges,
    top_endpoints: [{ method: 'GET', endpoint: internal, value: 42 }],
  } }));
  await page.goto('/monitoring');
  const meter = (name: string) => page.getByRole('meter', { name, exact: true });
  const refresh = page.getByRole('button', { name: 'Refresh' });
  await expect(meter('CPU')).toHaveAttribute('aria-valuenow', '0');
  await expect(meter('Requests / sec')).toHaveAttribute('aria-valuenow', '0');
  for (const name of ['Memory', 'p95 latency', 'Success (non-5xx)']) {
    await expect(page.getByRole('img', { name: `${name} unavailable` })).toBeVisible();
  }
  await expect(page.getByText('No samples in this window')).toHaveCount(4);
  await expect(page.getByText(internal)).toHaveCount(0);
  gauges = { cpu_pct: 25, memory_pct: 10, request_rate_rps: 28, latency_p95_ms: 1250, success_rate_pct: 99.5, disk_pct: 52 };
  await refresh.click();
  await expect(page.getByRole('meter')).toHaveCount(6);
  await expect(meter('Requests / sec')).toHaveAttribute('aria-valuemax', '50');
  await expect(meter('p95 latency')).toHaveAttribute('aria-valuemax', '2000');
  await expect(meter('p95 latency')).toHaveAttribute('aria-valuetext', '1250 ms');
  status = 503;
  await refresh.click();
  await expect(page.getByRole('alert')).toContainText('Showing stale data');
  await expect(meter('CPU')).toHaveAttribute('aria-valuenow', '25');
  status = 403;
  await refresh.click();
  await expect(page.getByText(/Access denied/)).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(0);
});

test('Home hands off an editable question and reopens an older cited brief without losing a draft', async ({ page }) => {
  const requests = await workspace(page, 'Admin');
  const first = 'Which renewals are coming up?';
  const next = 'What are the payment terms?';
  const draft = 'Is there a termination clause?';
  const input = page.getByRole('textbox', { name: 'Research objective' });
  const home = page.getByRole('link', { name: 'Home', exact: true });
  const launch = page.getByRole('button', { name: 'Create brief', exact: true });
  const goals: string[] = [];
  await page.route('**/api/v1/agent/stream', route => {
    const { goal } = route.request().postDataJSON();
    goals.push(goal);
    const answer = goal === first ? 'Renew in July' : 'Net 30 days';
    const event = { type: 'final', iterations: 1, final_answer: `${answer} (document id=${uuid}).`, stopped_reason: 'completed' };
    return route.fulfill({ contentType: 'text/event-stream', body: `data: ${JSON.stringify(event)}\n\n` });
  });
  await page.goto('/dashboard');
  for (const question of [first, next]) {
    await expect(input).toHaveValue('');
    await input.fill(question);
    await page.getByRole('button', { name: 'Continue to Research Desk' }).click();
    await expect(page).toHaveURL(/\/chat$/);
    await expect(input).toHaveValue(question);
    const selected = page.getByRole('checkbox', { name: document.filename });
    await expect(selected).toBeChecked();
    await selected.uncheck();
    await expect(launch).toBeDisabled();
    await selected.check();
    expect(goals).not.toContain(question);
    await launch.click();
    await expect(page.getByRole('article')).toContainText(question);
    await home.click();
  }
  await input.fill(next);
  await input.press('Enter');
  await expect(launch).toBeEnabled();
  await expect(input).toHaveValue(next);
  await input.fill(draft);
  await home.click();
  await expect(input).toHaveValue(draft);
  await page.getByRole('button', { name: `Open brief: ${first}` }).click();
  await expect(input).toHaveCount(0);
  const article = page.getByRole('article');
  await expect(article).toContainText('Renew in July');
  await expect(article.getByRole('link', { name: 'Renewals.pdf' })).toHaveAttribute('href', `/document/${uuid}`);
  await page.reload();
  await expect(article).toContainText('Renew in July');
  await page.getByRole('button', { name: 'New research' }).click();
  await expect(input).toHaveValue(draft);
  expect(goals).toEqual([first, next]);
  expect(requests.some(path => path.startsWith('/analytics/'))).toBe(false);
});

test('mobile history expands in place and resets on an account change', async ({ page }) => {
  await workspace(page, 'Admin');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    sessionStorage.setItem('indoc.research.desk', JSON.stringify({
      version: 1, owner: '1:Admin', priorRuns: [1, 2, 3, 4].map(i => ({
        id: String(i), goal: `Question ${i}`, answer: `Findings ${i}`, steps: i, at: '2026-01-05T12:00:00Z',
      })),
    }));
  });
  await page.goto('/dashboard');
  const oldest = page.getByRole('button', { name: 'Open brief: Question 4' });
  await expect(page.getByRole('button', { name: /Open brief/ })).toHaveCount(3);
  await page.getByRole('button', { name: /All briefs/ }).click();
  await oldest.click();
  await expect(page.getByRole('article')).toContainText('Findings 4');
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { id: 2, role: 'Admin', full_name: 'Another User' } }));
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Your first brief' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Open brief/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Research objective' })).toHaveValue('');
});

test('readiness distinguishes zero indexed documents, missing totals and an empty library', async ({ page }) => {
  await workspace(page, 'Viewer');
  let ready: number | null = 0;
  let empty = false;
  await page.route('**/api/v1/files/list?*', route => {
    const indexed = new URL(route.request().url()).searchParams.get('status') === 'indexed';
    return route.fulfill({ json: indexed ? { documents: [], total: ready } : { documents: empty ? [] : [{ ...document, status: 'uploaded' }], total: empty ? 0 : 1 } });
  });
  await page.goto('/dashboard');
  const meter = page.getByRole('meter', { name: 'Library readiness' });
  await expect(meter).toHaveAttribute('aria-valuenow', '0');
  ready = null;
  await page.reload();
  await expect(page.getByText('Renewals.pdf')).toBeVisible();
  await expect(meter).toHaveCount(0);
  empty = true;
  await page.reload();
  await expect(page.getByText(/No documents yet/)).toBeVisible();
  await expect(meter).toHaveCount(0);
  await page.getByRole('button', { name: 'Find deadlines' }).click();
  await expect(page.getByRole('textbox', { name: 'Research objective' })).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('research activity uses completed steps without exposing traces or source IDs', async ({ page }) => {
  await workspace(page, 'Viewer');
  const events = [
    { type: 'start', tools_available: ['search_documents', 'read_document', 'finish'] },
    ...[1, 2, 3, 4].map(step => ({ type: 'step', step, action: 'read_document', thought: internal, observation: internal })),
    { type: 'final', iterations: 4, final_answer: `The renewal window is 60 days (document id=${uuid}).`, stopped_reason: 'completed' },
  ];
  await page.route('**/api/v1/agent/stream', route => route.fulfill({
    contentType: 'text/event-stream', body: events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''),
  }));
  await page.goto('/chat');
  await page.getByRole('textbox', { name: 'Research objective' }).fill('Review renewal terms');
  await page.getByRole('button', { name: 'Create brief', exact: true }).click();
  await expect(page.getByRole('article')).toContainText('60 days');
  await expect(page.getByRole('article')).not.toContainText(uuid);
  await expect(page.getByRole('link', { name: 'Renewals.pdf' })).toHaveAttribute('href', `/document/${uuid}`);
  await page.getByRole('button', { name: 'Run progress' }).click();
  await expect(page.getByRole('meter', { name: 'Step budget' })).toHaveAttribute('aria-valuetext', '66.7%');
  await expect(page.getByRole('meter', { name: 'Tools used' })).toHaveAttribute('aria-valuetext', '50.0%');
  await page.getByRole('button', { name: 'Activity' }).click();
  await expect(page.getByText('Step 4', { exact: true })).toBeVisible();
  await expect(page.getByText(internal)).toHaveCount(0);
  const elapsed = await page.getByText(/^Elapsed/).textContent();
  await page.reload();
  await page.getByRole('button', { name: 'Run progress' }).click();
  await expect(page.getByText(/^Elapsed/)).toHaveText(elapsed!);
  await expect(page.getByRole('meter', { name: 'Step budget' })).toHaveAttribute('aria-valuetext', '66.7%');

  await page.route('**/api/v1/chat/chat', route => route.fulfill({ json: {
    response: {
      id: 'reply', role: 'assistant', created_at: document.created_at,
      content: `Notify the supplier by May (document id=${uuid}).`,
      message_metadata: { scope: 'selected', sources: [{ id: uuid }], model_used: internal },
    },
  } }));
  await page.getByRole('button', { name: 'Ask follow-up' }).click();
  const followUp = page.getByRole('dialog', { name: 'Ask follow-up' });
  await followUp.getByRole('textbox', { name: 'Follow-up question' }).fill('When should we give notice?');
  await followUp.getByRole('button', { name: 'Send message' }).click();
  await expect(followUp).toContainText('Notify the supplier by May (Source 1).');
  await expect(followUp).not.toContainText(uuid);
  await expect(followUp).not.toContainText(internal);
});
