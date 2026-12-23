import { expect, signIn, test } from './fixtures';

test('a signed-out visitor is sent to the sign-in page', async ({ page }) => {
  await page.goto('/assets', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/auth/);
});

test('a wrong password is refused', async ({ page }) => {
  await signIn(page, 'wrong-password');
  await expect(page.getByText(/invalid/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/auth/);
});

test('an admin signs in and stays signed in after a reload', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
});
