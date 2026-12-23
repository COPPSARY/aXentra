import { createAsset, expect, signIn, test } from './fixtures';

test('an asset is created, loaned, and returned to storage', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
  const assetUrl = await createAsset(page, 'Loan laptop');
  await expect(page.getByText('In Storage').first()).toBeVisible();

  await page.goto('/assets/loans/new', { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'Borrower' }).click();
  await page.getByText('Jane Borrower').first().click();
  await page.getByRole('textbox', { name: 'Asset type' }).click();
  await page.getByText('Laptop', { exact: true }).first().click();
  await expect(page.getByText('Loan laptop')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Create Loan' }).click();
  await expect(page).toHaveURL(/\/assets\/loans\/\d+/);
  const loanUrl = page.url();

  await page.goto(assetUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Loaned', { exact: true }).first()).toBeVisible();

  await page.goto(loanUrl, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  await page.getByRole('button', { name: 'Return All', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /return/i }).click();
  await expect(page.getByText('1 of 1 returned')).toBeVisible();

  await page.goto(assetUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('In Storage', { exact: true }).first()).toBeVisible();
});
