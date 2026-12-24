import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('.application')).toHaveAttribute('aria-busy', 'false');
}

test('report editing, defaults, review, publication and revision restore form one workflow', async ({
  page
}) => {
  await open(page, '/reports?id=revenue-overview');
  await page.getByRole('button', { name: 'Edit report', exact: true }).click();
  await page.getByRole('button', { name: 'Add block', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Type', { exact: true }).selectOption('text');
  await editor.getByLabel('Title', { exact: true }).fill('Review context');
  await editor
    .getByLabel('Content', { exact: true })
    .fill('Compare completed reporting periods only.');
  await editor.getByRole('button', { name: 'Apply block' }).click();
  await page.getByLabel('Report channel').selectOption('Retail');
  await page.getByRole('button', { name: 'Use as defaults' }).click();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review context' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Report channel')).toHaveValue('Retail');
  await page.getByRole('button', { name: 'Activity', exact: true }).click();
  await page.locator('.inspector').getByRole('button', { name: 'Submit for review' }).click();
  await page.locator('.inspector').getByRole('button', { name: 'Approve and publish' }).click();
  await expect(page.locator('.inspector-title')).toContainText('Published');
  await page.locator('.inspector').getByRole('button', { name: 'History', exact: true }).click();
  await page
    .locator('.revision')
    .last()
    .getByRole('button', { name: 'Restore for review' })
    .click();
  await expect(page.getByRole('heading', { name: 'Review context' })).toHaveCount(0);
  await expect(page.locator('.inspector-title')).toContainText('In review');
});

test('natural-language template executes, follow-ups retain context, and corrections enter review', async ({
  page
}) => {
  await open(page, '/questions');
  await page
    .getByLabel('Question or follow-up', { exact: true })
    .fill('How many active accounts do we have?');
  await page.getByRole('button', { name: 'Run question' }).click();
  await expect(page.locator('.answer-summary')).toContainText('1,238');
  await page.getByRole('button', { name: 'Propose correction' }).click();
  await page
    .getByLabel('Correction and supporting source')
    .fill(
      'An active account requires activity in the last 30 days; reconcile with the approved account definition.'
    );
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.goto('/knowledge');
  await page.getByRole('button', { name: /^Review queue/ }).click();
  await expect(page.locator('.data-table')).toContainText('Correction: How many active accounts');
  await page.goto('/questions?id=question-1');
  await expect(page.locator('.answer-chart svg')).toBeVisible();
  await page.getByLabel('Question or follow-up').fill('Only Retail for the last 3 months');
  await page.getByRole('button', { name: 'Run question' }).click();
  await expect(page.locator('.answer-summary')).toContainText('3 month values');
  await page.getByRole('button', { name: 'SQL', exact: true }).click();
  await expect(page.locator('.answer-sql pre')).toContainText("channel = 'Retail'");
  await expect(page.locator('.answer-sql pre')).toContainText('2026-10-01');
});

test('investigation acknowledgment, handoff, comments, recheck, and resolution persist', async ({
  page
}) => {
  await open(page, '/investigations?id=investigation-1042');
  await page.getByRole('button', { name: 'Acknowledge', exact: true }).click();
  await expect(page.locator('.detail-meta')).toContainText('Acknowledged');
  await page
    .getByLabel('Next step and owner')
    .fill('Ava: compare completed-order totals with the source owner.');
  await page.getByRole('button', { name: 'Save handoff' }).click();
  await page
    .getByLabel('Add investigation note', { exact: true })
    .fill('Verified the comparison window; no causal conclusion yet.');
  await page.getByRole('button', { name: 'Post note' }).click();
  await page.getByRole('button', { name: 'Recheck', exact: true }).click();
  await expect(page.locator('.case-comments')).toContainText('Recheck');
  await page
    .getByLabel('Resolution or dismissal reason')
    .fill('Reviewed with the source owner; no further action required for this snapshot.');
  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await page.reload();
  await expect(page.locator('.detail-meta')).toContainText('Resolved');
  await expect(page.getByLabel('Next step and owner')).toHaveValue(/Ava: compare/);
  await expect(page.locator('.case-comments')).toContainText('Verified the comparison window');
});

test('monitors execute real conditions, retain run history, and protect critical snoozes', async ({
  page
}) => {
  await open(page, '/monitors?id=source-freshness');
  await expect(page.getByRole('button', { name: 'Snooze monitor', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Run check', exact: true }).click();
  await expect(page.locator('.result-note')).toContainText('26.5');
  await expect(page.locator('.run-panel tbody tr').first()).toContainText('Triggered');
  await page.reload();
  await expect(page.locator('.run-panel tbody tr').first()).toContainText('26.5');
  await page.goto('/monitors?id=revenue-drop');
  await page.getByRole('button', { name: 'Pause monitor' }).click();
  await expect(page.getByRole('button', { name: 'Resume monitor' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume monitor' }).click();
  await expect(page.getByRole('button', { name: 'Pause monitor' })).toBeVisible();
});

test('knowledge import preserves attribution and revisions through approval and archive recovery', async ({
  page
}) => {
  await open(page, '/knowledge');
  await page.locator('input[type=file]').setInputFiles({
    name: 'Margin policy.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(
      '# Margin policy\nUse approved delivery costs from the same reporting period.'
    )
  });
  await expect(page.locator('.inspector')).toContainText('Margin policy');
  await page.locator('.inspector').getByRole('button', { name: 'Approve', exact: true }).click();
  await page.locator('.inspector').getByRole('button', { name: 'Comments', exact: true }).click();
  await page
    .getByLabel('Add a comment', { exact: true })
    .fill('Reviewed against the source policy.');
  await page.getByRole('button', { name: 'Post comment' }).click();
  await expect(page.locator('.comments')).toContainText('Reviewed against');
  await page.locator('.inspector').getByRole('button', { name: 'Details', exact: true }).click();
  await page.locator('.inspector').getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Close details' }).click();
  await page.goto('/trash');
  await expect(page.locator('.data-table')).toContainText('Margin policy');
  await page.getByRole('button', { name: 'Details for Margin policy', exact: true }).click();
  await page.getByRole('button', { name: 'Restore item', exact: true }).click();
  await expect(page.locator('.inspector-title')).toContainText('Draft');
});

test('chart drill-through preserves quoted labels and null values', async ({ page }) => {
  await open(page, '/studio');
  const run = page.locator('.sql-toolbar .btn.dark');
  await expect(run).toBeVisible();
  await page
    .getByRole('textbox', { name: 'SQL query editor', exact: true })
    .fill("SELECT 'O''Reilly' AS label, 4 AS amount UNION ALL SELECT NULL, 7;");
  await run.click();
  await expect(run).toBeVisible();
  await page.getByRole('button', { name: 'Chart', exact: true }).click();
  await page.getByLabel('Chart type').selectOption('horizontal');
  await page.getByRole('button', { name: "View O'Reilly records", exact: true }).click();
  await expect(page.locator('.records-dialog tbody')).toContainText("O'Reilly");
  await page.getByRole('button', { name: 'Close records' }).click();
  await page.getByRole('button', { name: 'View Unknown records', exact: true }).click();
  await expect(page.locator('.records-dialog tbody')).toContainText('NULL');
});

test('desktop and mobile workflows have no horizontal page overflow or serious accessibility violations', async ({
  page
}) => {
  test.setTimeout(120_000);
  for (const mobile of [false, true]) {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1512, height: 982 });
    for (const path of [
      '/',
      '/reports?id=revenue-overview',
      '/questions?id=question-1',
      '/data',
      '/knowledge',
      '/monitors?id=source-freshness',
      '/investigations?id=investigation-1042',
      '/settings?section=members',
      '/studio'
    ]) {
      await open(page, path);
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, `${path} at ${mobile ? 'mobile' : 'desktop'}`).toBe(false);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => n.target).slice(0, 4)
        })),
        `${path} ${mobile ? 'mobile' : 'desktop'}`
      ).toEqual([]);
    }
  }
});
