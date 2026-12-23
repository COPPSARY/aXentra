import { test as base, expect, type Page } from '@playwright/test';

/** Seeded by `backend/src/shared/tests/helpers/e2eServer.ts`. */
export const ADMIN = { username: 'e2e_admin', password: 'E2e-password-1' };

export const signIn = async (page: Page, password = ADMIN.password) => {
  await page.goto('/auth', { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'Username' }).fill(ADMIN.username);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

/** Creates an asset through the form and returns the URL of its detail page. */
export const createAsset = async (page: Page, name: string): Promise<string> => {
  await page.goto('/assets/types/1/new', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Asset name').fill(name);
  await page.getByRole('button', { name: 'Product', exact: true }).click();
  await page.getByRole('option', { name: 'Latitude 5420' }).click();
  await page.getByRole('button', { name: 'Create asset' }).click();
  await expect(page).toHaveURL(/\/assets\/types\/1\/assets\/\d+/);
  return page.url();
};

export const test = base.extend<{ pageErrors: string[] }>({
  /** Fails any test during which the app threw an uncaught error. */
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      // Fonts and other outside requests must not decide whether a test passes.
      await page.route(
        (url) => url.hostname !== 'localhost',
        (route) => route.abort(),
      );
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
