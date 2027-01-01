import { expect, test } from '@playwright/test';

const bundle = {
  roadmaps: [
    {
      id: 'rm-a', name: 'Test long course', category: 'ai', sourceFile: 'Plan.html',
      phases: [
        { id: 'a1', title: 'First phase', steps: [{ id: 's1', title: 'Whole course', estimateMinutes: 2400 }] },
        { id: 'a2', title: 'Second phase', steps: [{ id: 's2', title: 'Later step', estimateMinutes: 30 }] },
      ],
    },
    { id: 'rm-b', name: 'Test same file', category: 'ai', sourceFile: 'Plan.html#b', phases: [] },
  ],
  guides: [{ id: 'g1', name: 'Test guide', topic: 'Testing', tags: ['test'], driveUrl: '', file: 'Plan.html', summary: 'A test.' }],
};

test('adds roadmaps and guides from the library, and plans a long course one session at a time', async ({ page }) => {
  await page.route(/\/api\/notion/, (r) => r.fulfill({ json: { status: 'not_connected' } }));
  await page.route(/\/api\/library\/import\.json/, (r) => r.fulfill({ json: bundle }));
  await page.goto('/roadmaps');
  await page.getByRole('button', { name: 'Import JSON' }).click();
  await page.getByRole('button', { name: 'Add from my library' }).click();
  await page.getByRole('button', { name: 'Import 2 roadmaps and 1 guides' }).click();

  await expect(page.getByRole('heading', { name: 'Test long course', level: 2 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Original' })).toHaveAttribute('href', '/api/library/Plan.html');
  await expect(page.getByText('Whole course', { exact: true })).toBeVisible();
  await expect(page.getByText('Later step')).toHaveCount(0);
  await page.getByRole('button', { name: /Second phase/ }).click();
  await expect(page.getByText('Later step')).toBeVisible();
  // Saving is debounced; give it time before leaving the page.
  await page.waitForTimeout(800);

  await page.goto('/guides');
  await expect(page.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/api/library/Plan.html');

  await page.goto('/');
  await expect(page.getByTestId('tray-step').first()).toContainText('90m session of 40h');
  await page.getByRole('button', { name: 'Add Whole course to today' }).click();
  await expect(page.getByTestId('day-drop')).toContainText('Whole course');
});

test('a missing document is explained', async ({ request }) => {
  const res = await request.get('/api/library/Nothing.html');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('library folder');
});
