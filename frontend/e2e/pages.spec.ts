import { expect, signIn, test } from './fixtures';

const PAGES: [path: string, heading: string][] = [
  ['/assets', 'Assets'],
  ['/assets/types/1', 'Laptop'],
  ['/assets/loans', 'Asset loans'],
  ['/custom', 'Custom types'],
  ['/files', 'Files'],
  ['/licenses', 'Software licenses'],
  ['/location', 'Locations'],
  ['/users', 'Users'],
  ['/users/profiles', 'Profiles'],
  ['/profile', 'Test Admin'],
];

test('every main page opens without a failed API request', async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard/);

  const failed: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });

  for (const [path, heading] of PAGES) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  }
  expect(failed).toEqual([]);
});
