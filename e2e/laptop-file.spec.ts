import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:4174' });
// One file, so one test at a time.
test.describe.configure({ mode: 'serial' });

const folder = process.env.E2E_DATA_DIR!;
const file = path.join(folder, 'planner.json');
const backups = path.join(folder, 'backups');
/** The tasks in the file, or null while it is missing or damaged. */
const titles = (): string[] | null => {
  try {
    return (JSON.parse(readFileSync(file, 'utf8')) as { tasks: Array<{ title: string }> }).tasks.map((t) => t.title);
  } catch {
    return null;
  }
};

/** An open window writes the file again if it disappears, so none may outlive its test. */
const extra: Page[] = [];
test.afterEach(async () => {
  for (const page of extra.splice(0)) await page.context().close();
});

test.beforeEach(() => {
  rmSync(file, { force: true });
  rmSync(backups, { recursive: true, force: true });
});

async function addTask(page: Page, title: string) {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task', { exact: true }).fill(title);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
const own = (page: Page) => page.getByRole('region', { name: 'My own tasks' });
async function freshPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4174', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  extra.push(page);
  return page;
}
async function openOwn(page: Page) {
  await page.goto('/tasks');
  const heading = page.getByRole('button', { name: /^My own tasks/ });
  await expect(heading).toBeVisible();
  if ((await heading.getAttribute('aria-expanded')) !== 'true') await heading.click();
}

test('saves to the file, and another browser opens the same planner', async ({ page, browser }) => {
  await page.goto('/');
  await page.waitForTimeout(600);
  expect(existsSync(file)).toBe(false); // a blank planner isn't saved
  await addTask(page, 'Buy milk');
  await expect.poll(titles).toEqual(['Buy milk']);
  expect(readdirSync(backups)).toHaveLength(1);
  const other = await freshPage(browser);
  await openOwn(other);
  await expect(own(other)).toContainText('Buy milk');
});

test('keeps progress after all browsing data is cleared', async ({ page }) => {
  await addTask(page, 'Buy milk');
  await expect.poll(titles).toEqual(['Buy milk']);
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((done) => (indexedDB.deleteDatabase('second-brain-2027-db').onblocked = done as () => void));
  });
  await page.goto('about:blank');
  await openOwn(page);
  await expect(own(page)).toContainText('Buy milk');
});

test('keeps a change made before the planner has finished opening', async ({ page }) => {
  await addTask(page, 'First');
  await expect.poll(titles).toEqual(['First']);
  await page.route('**/api/planner-file', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await addTask(page, 'Very early');
  await expect.poll(() => titles()?.sort(), { timeout: 12_000 }).toEqual(['First', 'Very early']);
});

test('two open windows keep each other’s changes', async ({ page, browser }) => {
  await addTask(page, 'First');
  await expect.poll(titles).toEqual(['First']);
  const other = await freshPage(browser);
  await other.goto('/tasks');
  await expect(other.getByRole('button', { name: /^My own tasks/ })).toContainText('0/1');
  // Both change something before either has seen the other.
  await Promise.all([addTask(page, 'From one'), addTask(other, 'From two')]);
  await expect.poll(() => titles()?.sort()).toEqual(['First', 'From one', 'From two']);
  for (const p of [page, other]) {
    await expect(p.getByRole('button', { name: /^My own tasks/ })).toContainText('0/3', { timeout: 8000 });
  }
});

test('says so when saving fails, then catches up', async ({ page }) => {
  await addTask(page, 'First');
  await expect.poll(titles).toEqual(['First']);
  await page.route('**/api/planner-file**', (route) => route.abort());
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task', { exact: true }).fill('While stopped');
  await page.keyboard.press('Enter');
  const warning = page.getByRole('alert').filter({ hasText: 'aren’t reaching the file' });
  await expect(warning).toBeVisible();
  await page.screenshot({ path: 'playwright-report/screens/file-warning.png' });
  expect(titles()).toEqual(['First']);
  await page.unroute('**/api/planner-file**');
  await warning.getByRole('button', { name: 'Try again' }).click();
  await expect(warning).toHaveCount(0);
  await expect.poll(titles).toContain('While stopped');
});

test('a change made just before closing is saved the next time', async ({ page }) => {
  await addTask(page, 'First');
  await expect.poll(titles).toEqual(['First']);
  await page.route('**/api/planner-file**', (route) => route.abort());
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task', { exact: true }).fill('Last second');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('about:blank');
  await page.unroute('**/api/planner-file**');
  await page.goto('/tasks');
  await expect.poll(titles).toContain('Last second');
});

test('restores a backup, keeping what was there', async ({ page }) => {
  await addTask(page, 'Keep me');
  await expect.poll(titles).toEqual(['Keep me']);
  const today = readdirSync(backups)[0]!;
  writeFileSync(path.join(backups, '2026-12-30.json'), readFileSync(path.join(backups, today)));
  await addTask(page, 'Mistake');
  await expect.poll(titles).toContain('Mistake');

  await page.goto('/settings');
  const section = page.getByRole('region', { name: 'Saved on this laptop' });
  await expect(section).toContainText(folder);
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'playwright-report/screens/backups-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'playwright-report/screens/backups-mobile.png' });
  // The copied file is the newest on disk except for today's own backup.
  await section.getByRole('button', { name: /^Restore the copy from/ }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await expect(section).toContainText('Restored the copy');
  await expect.poll(titles).toEqual(['Keep me']);
  await expect.poll(() => readdirSync(backups).filter((n) => n.startsWith('before-restore-')).length).toBe(1);
  const kept = readdirSync(backups).find((n) => n.startsWith('before-restore-'))!;
  expect(readFileSync(path.join(backups, kept), 'utf8')).toContain('Mistake');
});

test('opens the last good copy when the file is damaged, and keeps the damaged one', async ({ page, browser }) => {
  await addTask(page, 'Safe');
  await expect.poll(titles).toEqual(['Safe']);
  await page.goto('about:blank');
  writeFileSync(file, '{"version": 8, "tasks": [');
  const other = await freshPage(browser);
  await openOwn(other);
  await expect(own(other)).toContainText('Safe');
  await expect(other.getByRole('status').filter({ hasText: 'couldn’t be read' })).toBeVisible();
  await expect.poll(titles).toEqual(['Safe']);
  expect(readdirSync(backups).some((n) => n.startsWith('unreadable-'))).toBe(true);
});

test('only answers the planner itself', async ({ request }) => {
  mkdirSync(folder, { recursive: true });
  const headers = { 'sec-fetch-site': 'cross-site' };
  expect((await request.get('/api/planner-file', { headers })).status()).toBe(403);
  expect((await request.put('/api/planner-file', { headers, data: {} })).status()).toBe(403);
  expect((await request.put('/api/planner-file', { data: { raw: '{}', baseRev: null } })).status()).toBe(400);
  expect((await request.get('/api/planner-file?backup=../planner.json')).status()).toBe(404);
});
