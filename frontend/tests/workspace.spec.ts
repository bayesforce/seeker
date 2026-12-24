import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.locator('.application')).toHaveAttribute('aria-busy', 'false');
}
async function sql(page: Page, text: string) {
  const run = page.locator('.sql-toolbar .btn.dark');
  await expect(run).toBeVisible();
  await page.getByRole('textbox', { name: 'SQL query editor', exact: true }).fill(text);
  await run.click();
  await expect(run).toBeVisible();
}

test('overview shows computed totals and filters the same snapshot', async ({ page }) => {
  await open(page);
  const revenue = page.getByTestId('overview-revenue');
  await expect(revenue).toHaveText('$373,814.58');
  await expect(page.locator('body')).toHaveCSS('font-family', /Instrument Sans/);
  await page.getByLabel('Overview period').selectOption('12');
  await expect(revenue).toHaveText('$740,595.94');
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible();
  await page.getByRole('button', { name: 'Online store', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Online store', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
});

test('SQL validates read-only queries, typed parameters, cancellation, and history', async ({
  page
}) => {
  await open(page, '/studio');
  await sql(page, 'SELECT COUNT(*) AS active_accounts FROM public.users WHERE active = 1;');
  await expect(page.locator('.sql-result tbody')).toContainText('1238');
  await sql(page, 'DELETE FROM public.users;');
  await expect(page.getByRole('alert')).toContainText('read-only');
  await sql(page, 'SELECT * FROM missing_table;');
  await expect(page.getByRole('alert')).toContainText('no such table');
  const editor = page.getByRole('textbox', { name: 'SQL query editor', exact: true });
  await editor.fill('SELECT :amount AS amount, :label AS label;');
  await page
    .locator('.parameters label')
    .filter({ hasText: ':amount' })
    .locator('input')
    .fill('24');
  await page
    .locator('.parameters label')
    .filter({ hasText: ':label' })
    .locator('input')
    .fill("O'Reilly");
  await page.locator('.sql-toolbar .btn.dark').click();
  await expect(page.locator('.sql-result tbody')).toContainText("O'Reilly");
  await expect(page.locator('.sql-result tbody')).toContainText('24');
  await editor.fill(
    'WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x < 100000000) SELECT SUM(x) AS total FROM n;'
  );
  await page.locator('.sql-toolbar .btn.dark').click();
  await page.getByRole('button', { name: 'Cancel query', exact: true }).first().click();
  await expect(page.getByRole('alert')).toContainText('Query cancelled');
  await sql(page, 'SELECT COUNT(*) AS users FROM public.users;');
  await expect(page.locator('.sql-result tbody')).toContainText('2129');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.locator('.query-history')).toContainText('Cancelled');
});

test('a SQL result persists as a saved question and a report block', async ({ page }) => {
  await open(page, '/studio');
  await sql(
    page,
    'SELECT city, total_spending FROM public.customers ORDER BY total_spending DESC;'
  );
  await page.getByLabel('Query name').fill('Customer spending review');
  await page.getByRole('button', { name: 'Chart', exact: true }).click();
  await page.getByLabel('Chart type').selectOption('horizontal');
  await page.getByLabel('Add to report', { exact: true }).selectOption('revenue-overview');
  await page.getByRole('button', { name: 'Add chart to draft' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Chart added' })).toBeVisible();
  await page.getByRole('button', { name: 'Save question', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Name', { exact: true })
    .fill('Customer spending review');
  await page.getByRole('dialog').getByRole('button', { name: 'Save question' }).click();
  await page.reload();
  await page.goto('/questions');
  await page
    .locator('.saved-question-scroll')
    .getByRole('link', { name: /Customer spending review/ })
    .click();
  await expect(page.locator('.answer-summary')).toContainText('Phoenix');
  await page.goto('/reports?id=revenue-overview');
  await expect(page.getByRole('heading', { name: 'Customer spending review' })).toBeVisible();
});

test('workspace switch isolates catalog results, search, and saved work', async ({ page }) => {
  await open(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page
    .getByRole('textbox', { name: 'Search workspace', exact: true })
    .fill('Revenue recognition');
  await expect(page.getByRole('dialog', { name: 'Search workspace' })).toContainText(
    'Revenue recognition policy'
  );
  await page.keyboard.press('Escape');
  await page.locator('.workspace-switch').click();
  await page
    .locator('#workspace-switcher')
    .getByRole('button', { name: /Northstar/ })
    .click();
  await expect(page.locator('.workspace-switch')).toContainText('Northstar');
  await expect(page.getByTestId('overview-revenue')).not.toHaveText('$373,814.58');
  await open(page, '/studio');
  await sql(page, 'SELECT COUNT(*) AS users FROM public.users;');
  const clientCount = await page.locator('.sql-result tbody').innerText();
  expect(clientCount).not.toContain('2129');
  await page.reload();
  await expect(page.locator('.workspace-switch')).toContainText('Northstar');
  await page.goto('/reports?id=revenue-overview');
  await expect(page.locator('.report-grid')).toHaveCount(0);
  await expect(page.locator('.artifact-title').filter({ hasText: 'Revenue overview' })).toHaveCount(
    0
  );
});

test('CSV reference import is reviewed, queryable, sortable and exportable', async ({ page }) => {
  await open(page, '/data');
  await page.locator('input[type=file]').setInputFiles({
    name: 'targets.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('region,target\nWest,45\nEast,80\n"North, UK",60\n')
  });
  await expect(page.locator('.inspector')).toContainText('targets.csv');
  await page.locator('.inspector').getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: 'Close details' }).click();
  await page.getByRole('button', { name: /^Tables/ }).click();
  await page
    .locator('.table-browser')
    .getByRole('button', { name: /ref_targets/ })
    .click();
  await expect(page.locator('.records-table tbody')).toContainText('North, UK');
  await page.locator('.records-table').getByRole('button', { name: 'target', exact: true }).click();
  await expect(page.locator('.records-table tbody tr').first()).toContainText('West');
  await page
    .locator('.records-table')
    .getByRole('button', { name: /target/ })
    .click();
  await expect(page.locator('.records-table tbody tr').first()).toContainText('East');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export table CSV', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/ref_targets.*\.csv/);
  await page.reload();
  await page.getByRole('button', { name: /^Tables/ }).click();
  await expect(
    page.locator('.table-browser').getByRole('button', { name: /ref_targets/ })
  ).toBeVisible();
});

test('collections, settings, membership drafts, and viewer controls persist', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'New report collection' }).click();
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Board reviews');
  await page.getByRole('button', { name: 'Create collection', exact: true }).click();
  await page.goto('/settings?section=workspace');
  await expect(page.locator('.settings-content')).toContainText('Board reviews');
  await page.goto('/settings?section=execution');
  await page.getByLabel('Preview row limit', { exact: true }).fill('350');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.reload();
  await expect(page.getByLabel('Preview row limit', { exact: true })).toHaveValue('350');
  await page.goto('/settings?section=members');
  await page.locator('.invite-form').getByLabel('Name', { exact: true }).fill('Review User');
  await page
    .locator('.invite-form')
    .getByLabel('Email', { exact: true })
    .fill('review@example.com');
  await page.getByRole('button', { name: 'Save invitation draft' }).click();
  await expect(page.locator('.members-table')).toContainText('review@example.com');
  await expect(
    page.locator('.members-table tr').filter({ hasText: 'review@example.com' })
  ).toContainText('Invited');
  await page.goto('/settings?section=profile');
  await page.getByLabel('Preview workspace role').selectOption('Viewer');
  await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'New report', exact: true })).toBeDisabled();
  await expect(page.locator('.create-trigger')).toBeDisabled();
});
