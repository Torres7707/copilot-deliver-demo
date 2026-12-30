import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

/** Matches the CSS breakpoint in `src/styles/app.css`: below 900px the cards win. */
const DESKTOP_BREAKPOINT = 900;

const COLUMN_HEADERS = ['Order', 'Customer', 'Status', 'Items', 'Total', 'Created'] as const;
const CARD_FIELDS = ['Customer', 'Items', 'Total', 'Created'] as const;
const STATUS_LABELS = ['Pending', 'Paid', 'Shipped', 'Cancelled'] as const;

function annotate(testInfo: TestInfo, acs: string[], state: string, route: string): void {
  for (const ac of acs) {
    testInfo.annotations.push({ type: 'ac', description: ac });
  }
  testInfo.annotations.push({ type: 'state', description: state });
  testInfo.annotations.push({ type: 'route', description: route });
  const vp = testInfo.project.use.viewport;
  if (vp) {
    testInfo.annotations.push({ type: 'viewport', description: vp.width + 'x' + vp.height });
  }
}

function isMobile(testInfo: TestInfo): boolean {
  const vp = testInfo.project.use.viewport;
  return (vp?.width ?? DESKTOP_BREAKPOINT) < DESKTOP_BREAKPOINT;
}

/** The container holding the visible presentation of the order list. */
function ordersContainer(page: Page, testInfo: TestInfo) {
  return isMobile(testInfo)
    ? page.getByRole('list')
    : page.getByRole('region', { name: 'Orders table' });
}

/** Data rows on desktop, cards on mobile. */
async function expectOrderCount(page: Page, testInfo: TestInfo, count: number): Promise<void> {
  if (isMobile(testInfo)) {
    await expect(page.getByRole('listitem')).toHaveCount(count);
    return;
  }
  await expect(
    page.getByRole('row').filter({ hasNot: page.getByRole('columnheader') }),
  ).toHaveCount(count);
}

/**
 * Full-page screenshots are written to disk and attached by path: the evidence
 * reporter only records image attachments that resolve to a real file, and it
 * hashes those files afterwards. The name carries the project so the desktop
 * and mobile artefacts never collide.
 */
async function attachScreenshot(testInfo: TestInfo, page: Page, name: string): Promise<void> {
  const fileName = `${name}-${testInfo.project.name}.png`;
  const file = testInfo.outputPath(fileName);
  await page.screenshot({ path: file, fullPage: true });
  await testInfo.attach(fileName, { path: file, contentType: 'image/png' });
}

/** Zero critical or serious accessibility violations, with the report attached. */
async function expectNoSeriousAxeViolations(testInfo: TestInfo, page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  await testInfo.attach('axe-report', {
    body: JSON.stringify(results),
    contentType: 'application/json',
  });
  expect(
    results.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    ),
  ).toEqual([]);
}

test.describe('Order Console', () => {
  test('AC-1 populated list shows every column and a summary line', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-1'], 'populated', '/?scenario=populated');

    await page.goto('/?scenario=populated');

    await expectOrderCount(page, testInfo, 8);
    await expect(page.getByText('Showing 8 of 8 orders')).toBeVisible();

    const container = ordersContainer(page, testInfo);
    const orders = container.getByText('ORD-1001');
    await expect(orders.first()).toBeVisible();

    if (isMobile(testInfo)) {
      await expect(page.getByRole('table')).toBeHidden();
      const firstCard = page.getByRole('listitem').first();
      for (const field of CARD_FIELDS) {
        await expect(firstCard.getByText(field, { exact: true })).toBeVisible();
      }
    } else {
      await expect(page.getByRole('list')).toBeHidden();
      for (const header of COLUMN_HEADERS) {
        await expect(page.getByRole('columnheader', { name: header })).toBeVisible();
      }
    }

    for (const label of STATUS_LABELS) {
      await expect(container.getByText(label, { exact: true }).first()).toBeVisible();
    }

    await attachScreenshot(testInfo, page, 'ac1-populated');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-2 status filter and search narrow the list and update the URL', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-2'], 'filtered', '/?scenario=populated');

    await page.goto('/?scenario=populated');
    await expectOrderCount(page, testInfo, 8);

    await page.getByLabel('Filter by status').selectOption('paid');

    await expectOrderCount(page, testInfo, 2);
    await expect(page).toHaveURL(/status=paid/);
    await expect(page.getByText('Showing 2 of 8 orders')).toBeVisible();

    await page.getByLabel('Search orders').fill('Noor');

    await expectOrderCount(page, testInfo, 1);
    await expect(page).toHaveURL(/q=Noor/);
    await expect(page.getByText('Showing 1 of 8 orders')).toBeVisible();
    await expect(ordersContainer(page, testInfo).getByText('ORD-1006').first()).toBeVisible();

    await attachScreenshot(testInfo, page, 'ac2-filtered');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-3 loading state announces itself', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-3'], 'loading', '/?scenario=loading');

    await page.goto('/?scenario=loading');

    const loading = page.getByRole('status').filter({ hasText: /loading/i });
    await expect(loading).toBeVisible();
    await expect(loading).toHaveText(/loading/i);

    await attachScreenshot(testInfo, page, 'ac3-loading');
    await expectNoSeriousAxeViolations(testInfo, page);

    // The announcement is transient: the list replaces it once the request resolves.
    await expectOrderCount(page, testInfo, 8);
  });

  test('AC-3 empty state offers a way to clear filters', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-3'], 'empty', '/?scenario=empty');

    await page.goto('/?scenario=empty');

    await expect(page.getByRole('heading', { name: 'No orders found' })).toBeVisible();
    await expect(page.getByText('Showing 0 of 8 orders')).toBeVisible();
    await expect(page.locator('.state--empty').getByRole('button', { name: 'Clear filters' })).toBeVisible();
    await expectOrderCount(page, testInfo, 0);

    await attachScreenshot(testInfo, page, 'ac3-empty');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-4 forbidden response shows an access-restricted alert with retry', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-4'], 'forbidden-403', '/?scenario=forbidden-403');

    await page.goto('/?scenario=forbidden-403');

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
    await expect(alert.getByText('You do not have permission to view orders.')).toBeVisible();

    const retried = page.waitForResponse(
      (response) => response.url().includes('/api/orders') && response.status() === 403,
    );
    await alert.getByRole('button', { name: 'Retry' }).click();
    await retried;

    await expect(page.getByRole('alert').getByRole('heading', { name: 'Access restricted' })).toBeVisible();

    await attachScreenshot(testInfo, page, 'ac4-forbidden');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-4 server error shows a server-error alert with retry', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-4'], 'server-error-500', '/?scenario=server-error-500');

    await page.goto('/?scenario=server-error-500');

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
    await expect(alert.getByText('Something went wrong on our side.')).toBeVisible();

    const retried = page.waitForResponse(
      (response) => response.url().includes('/api/orders') && response.status() === 500,
    );
    await alert.getByRole('button', { name: 'Retry' }).click();
    await retried;

    await expect(page.getByRole('alert').getByRole('heading', { name: 'Something went wrong' })).toBeVisible();

    await attachScreenshot(testInfo, page, 'ac4-server-error');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-5 invalid create shows inline field errors and adds no row', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-5'], 'validation-error', '/?scenario=validation-error');

    await page.goto('/?scenario=validation-error');
    await expectOrderCount(page, testInfo, 8);

    await page.getByRole('button', { name: 'New order' }).click();
    await page.getByLabel('Email address').fill('not-an-email');
    await page.getByRole('button', { name: 'Create order' }).click();

    await expect(page.getByText('Customer name is required.')).toBeVisible();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByText('Order must contain at least one item.')).toBeVisible();
    await expect(page.getByText('Total cannot be negative.')).toBeVisible();
    await expect(page.getByLabel('Customer name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');

    await expectOrderCount(page, testInfo, 8);
    await expect(page.getByText('Showing 8 of 8 orders')).toBeVisible();

    await attachScreenshot(testInfo, page, 'ac5-validation');
    await expectNoSeriousAxeViolations(testInfo, page);
  });

  test('AC-5 valid create adds the order and announces success', async ({ page }, testInfo) => {
    annotate(testInfo, ['AC-5'], 'populated', '/?scenario=populated');

    await page.goto('/?scenario=populated');
    await expectOrderCount(page, testInfo, 8);

    await page.getByRole('button', { name: 'New order' }).click();
    await page.getByLabel('Customer name').fill('Ada Lovelace');
    await page.getByLabel('Email address').fill('ada.lovelace@example.com');
    await page.getByLabel('Number of items').fill('2');
    await page.getByLabel('Total (USD)').fill('128.4');
    await page.getByRole('button', { name: 'Create order' }).click();

    await expectOrderCount(page, testInfo, 9);
    await expect(page.getByText('Showing 9 of 9 orders')).toBeVisible();
    await expect(ordersContainer(page, testInfo).getByText('Ada Lovelace').first()).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(/Order ORD-\d+ created for Ada Lovelace\./);

    await attachScreenshot(testInfo, page, 'ac5-created');
    await expectNoSeriousAxeViolations(testInfo, page);
  });
});
