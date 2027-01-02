import { expect, test } from '@playwright/test';

const bundle = {
  courses: [
    {
      id: 'c-a', name: 'Test long course', category: 'ai', sourceFile: 'Plan.html',
      sections: [
        { id: 'a1', title: 'First section', tasks: [{ id: 's1', title: 'Whole course', estimateMinutes: 2400 }] },
        { id: 'a2', title: 'Second section', tasks: [{ id: 's2', title: 'Later task', estimateMinutes: 30 }] },
      ],
    },
    { id: 'c-b', name: 'Test other course', category: 'ai', sourceFile: 'Plan.html#b', sections: [{ id: 'b1', title: 'Only section', tasks: [] }] },
  ],
  guides: [{ id: 'g1', name: 'Test guide', topic: 'Testing', tags: ['test'], driveUrl: '', file: 'Plan.html', summary: 'A test.' }],
};

test('adds courses and guides from the library, and plans a long course one session at a time', async ({ page }) => {
  await page.route(/\/api\/notion/, (r) => r.fulfill({ json: { status: 'not_connected' } }));
  await page.route(/\/api\/library\/import\.json/, (r) => r.fulfill({ json: bundle }));
  // The old address still works.
  await page.goto('/roadmaps');
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByRole('button', { name: 'Import your courses' }).click();
  await page.getByRole('button', { name: 'Add from my library' }).click();
  await page.getByRole('button', { name: 'Import 2 courses and 1 guides' }).click();

  await page.getByRole('button', { name: /Test long course/ }).click();
  await expect(page.getByRole('link', { name: 'Original' })).toHaveAttribute('href', '/api/library/Plan.html');
  await expect(page.getByTestId('task-row')).toContainText(['Whole course']);
  await expect(page.getByText('Later task')).toHaveCount(0);
  await page.getByRole('button', { name: /Second section/ }).click();
  await expect(page.getByText('Later task')).toBeVisible();

  await expect(page.getByTestId('task-row').first()).toContainText('in 90m sessions');
  await page.getByRole('button', { name: 'Add Whole course to today' }).click();
  await expect(page.getByRole('button', { name: 'Take Whole course off today' })).toBeVisible();
  // Saving is debounced; give it time before leaving the page.
  await page.waitForTimeout(800);

  await page.goto('/guides');
  await expect(page.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/api/library/Plan.html');

  await page.goto('/');
  const row = page.getByTestId('day-task').filter({ hasText: 'Whole course' });
  await expect(row).toContainText('90m session of 40h');
  // Ticking it finishes the session, not the course.
  await row.getByRole('checkbox').click();
  await expect(row.getByRole('checkbox')).toBeChecked();
  await page.waitForTimeout(800);
  await page.goto('/tasks?course=c-a');
  await expect(page.getByRole('checkbox', { name: 'Whole course, finished' })).not.toBeChecked();
});

test('a missing document is explained', async ({ request }) => {
  const res = await request.get('/api/library/Nothing.html');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('library folder');
});

test('chess courses are on the Chess page, not in Tasks', async ({ page }) => {
  await page.route(/\/api\/notion/, (r) => r.fulfill({ json: { status: 'not_connected' } }));
  const chess = { id: 'c-c', name: 'Test chess course', category: 'chess', sections: [{ id: 'k1', title: 'Openings', tasks: [{ id: 'k', title: 'Learn the Italian', estimateMinutes: 30 }] }] };
  await page.route(/\/api\/library\/import\.json/, (r) => r.fulfill({ json: { ...bundle, courses: [...bundle.courses, chess] } }));
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Import your courses' }).click();
  await page.getByRole('button', { name: 'Add from my library' }).click();
  await page.getByRole('button', { name: 'Import 3 courses and 1 guides' }).click();
  await expect(page.getByRole('button', { name: /Test long course/ })).toBeVisible();
  await expect(page.getByText('Test chess course')).toHaveCount(0);
  await page.getByLabel('Search all tasks').fill('italian');
  await expect(page.getByText('Nothing matches that')).toBeVisible();
  await page.waitForTimeout(800);

  await page.goto('/chess?course=c-c');
  await expect(page.getByText('Test long course')).toHaveCount(0);
  await expect(page.getByText('My own tasks')).toHaveCount(0);
  for (const gone of ['Mistake Deck', 'Rating History', 'Training Log']) await expect(page.getByRole('main').getByText(gone)).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Learn the Italian to today' }).click();
  await expect(page.getByRole('button', { name: 'Take Learn the Italian off today' })).toBeVisible();
  await page.waitForTimeout(800);

  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: 'Today column' })).toBeVisible();
  await expect(page.getByText('Learn the Italian')).toHaveCount(0);

  await page.goto('/');
  await expect(page.getByTestId('day-task').filter({ hasText: 'Learn the Italian' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Test chess course' })).toHaveAttribute('href', '/chess?course=c-c');
});
