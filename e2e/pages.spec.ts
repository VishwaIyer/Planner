import { expect, test } from '@playwright/test';
import { contrast } from './contrast';

const PAGES = ['agents', 'budget', 'career', 'chess', 'clients', 'content', 'fitness', 'food', 'guides', 'habits', 'inbox', 'links',
  'papers', 'reel', 'review', 'settings', 'share', 'tasks', 'workouts'];

for (const path of PAGES)
  test(`${path} is warm and readable`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/notion*', (r) => r.fulfill({ json: { status: 'not_connected' } }));
    await page.goto(`/${path}`);
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `playwright-report/screens/page-${path}-${info.project.name}.png` });
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 2600 });
    const ratios = await contrast(page, 'body');
    expect(ratios.length).toBeGreaterThan(5);
    expect(ratios.filter((r) => r.worst < r.needed)).toEqual([]);
    expect(errors).toEqual([]);
  });

const ALL = ['', ...PAGES];
for (const width of [660, 794, 1024])
  for (const start of [0, 5, 10, 15])
  test(`the sidebar shows and nothing is cut off at ${width} wide, pages from ${start + 1}`, async ({ page }, info) => {
    test.skip(info.project.name.startsWith('mobile'), 'phones use the bottom menu');
    await page.route('**/api/notion*', (r) => r.fulfill({ json: { status: 'not_connected' } }));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 674 });
    for (const path of ALL.slice(start, start + 5)) {
      await page.goto(`/${path}`);
      await expect(page.getByRole('complementary', { name: 'Primary navigation' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeHidden();
      await expect(page.locator('main h1, main h2').first()).toBeVisible();
      const cut = await page.evaluate(() => [...document.querySelectorAll('main button, main a, main input, main select, main h1, main h2, main p')]
        .filter((el) => !el.closest('.overflow-x-auto') && el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => el.textContent?.slice(0, 40)));
      expect.soft(cut, `/${path}`).toEqual([]);
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
      if (!path || path === 'content') await page.screenshot({ path: `playwright-report/screens/width-${width}-${path || 'home'}.png` });
      if (!path) expect((await contrast(page, '.dash-hero, .dash-panel')).filter((r) => r.worst < r.needed)).toEqual([]);
    }
  });
