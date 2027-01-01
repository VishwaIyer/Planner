import { expect, test } from '@playwright/test';
import { contrast } from './contrast';
import { createInitialSecondBrainState } from '../src/lib/store/seedDefaults';

const PAGES = ['agents', 'budget', 'career', 'chess', 'clients', 'content', 'fitness', 'guides', 'habits', 'inbox', 'links',
  'papers', 'reel', 'review', 'roadmaps', 'settings', 'share', 'tasks', 'workouts'];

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

test('the chess board and rating chart are readable', async ({ page }, info) => {
  const now = new Date();
  const s = createInitialSecondBrainState(now.toISOString());
  const state = {
    ...s,
    chessMistakes: [{
      id: 'm1', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 3', sideToMove: 'w', playedMove: 'd3', bestMove: 'Qxf7#',
      theme: 'Mate', notes: '', intervalDays: 1, easeFactor: 2.5, repetitions: 0, nextReviewDateKey: '2026-12-01', lastReviewedAt: null, createdAt: now.toISOString(),
    }],
    chessRatings: [1400, 1450, 1520].map((rating, i) => ({ id: `r${i}`, dateKey: `2026-12-0${i + 1}`, platform: 'lichess', timeControl: 'rapid', rating })),
  };
  await page.addInitScript((v) => localStorage.setItem('second-brain-2027-state-v1', v), JSON.stringify(state));
  await page.goto('/chess');
  await expect(page.locator('main svg rect').first()).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/chess-board-${info.project.name}.png` });
  expect((await contrast(page, 'body')).filter((r) => r.worst < r.needed)).toEqual([]);
  await page.getByText('Rating History').click();
  await expect(page.locator('main svg circle').first()).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/chess-chart-${info.project.name}.png` });
  expect((await contrast(page, 'body')).filter((r) => r.worst < r.needed)).toEqual([]);
});
