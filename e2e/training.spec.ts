import { expect, test, type Page } from '@playwright/test';
import { samplePlan } from '../src/lib/domain/__tests__/samplePlan';
import { contrast } from './contrast';

/** Opens the app on a given day with a made-up plan, never the real one. */
async function openOn(page: Page, now: string) {
  await page.clock.setFixedTime(new Date(now));
  await page.route(/\/api\/notion/, (r) => r.fulfill({ json: { status: 'not_connected' } }));
  await page.route('**/api/library/training-plan.json', (r) => r.fulfill({ json: samplePlan }));
  await page.goto('/');
  await page.getByRole('region', { name: 'Gym', exact: true }).getByRole('button', { name: 'Load my plan' }).click();
  await expect(card(page, 'Gym').getByText(/Week 1/)).toBeVisible();
}
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const saved = (page: Page) => page.waitForTimeout(800);

test('the Gym card logs a session with its weights, and undo takes it back', async ({ page }, info) => {
  await openOn(page, '2027-01-04T10:00:00Z');
  const gym = card(page, 'Gym');
  await expect(gym).toContainText('Week 1 of 6');
  await gym.getByRole('button', { name: /^Box squat/ }).click();
  await expect(gym).toContainText('Swap: step-ups.');
  await gym.getByLabel('Box squat, kg').fill('12,5');
  await gym.screenshot({ path: `playwright-report/screens/gym-card-${info.project.name}.png` });
  await gym.getByRole('button', { name: 'Mark done' }).click();
  await expect(gym).toContainText('Done today');
  await expect(gym.getByRole('button', { name: 'Mon 4 Jan: Lift day, done' })).toBeVisible();

  await saved(page);
  await page.goto('/fitness');
  await expect(page.getByText('Box squat 3×10 @ 12.5kg')).toBeVisible();
  await page.goto('/');
  await expect(card(page, 'Gym').getByLabel('Box squat, kg')).toHaveValue('12.5');
  await card(page, 'Gym').getByRole('button', { name: 'Undo' }).click();
  await expect(card(page, 'Gym').getByRole('button', { name: 'Mark done' })).toBeVisible();
  await saved(page);
  await page.goto('/fitness');
  await expect(page.getByText('No sessions logged yet')).toBeVisible();
});

test('before the plan starts, the cards say what to do first', async ({ page }) => {
  await openOn(page, '2027-01-03T10:00:00Z');
  await expect(card(page, 'Gym')).toContainText('Starts Mon 4 Jan');
  await expect(card(page, 'Gym').getByRole('button', { name: 'Mark done' })).toHaveCount(0);
  await expect(card(page, 'Food')).toContainText('Your food plan starts Mon 4 Jan');
  await expect(card(page, 'Food')).toContainText('Cook today: cook beans.');
  await saved(page);
  await card(page, 'Gym').getByRole('link', { name: 'Do the starting tests' }).click();
  await expect(page.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Push-ups, Start').fill('10');
  await page.getByLabel('Plank, Start').fill('45');
  await saved(page);
  await page.goto('/');
  await expect(card(page, 'Gym')).toContainText('Starts Mon 4 Jan');
  await expect(card(page, 'Gym').getByRole('link', { name: 'Do the starting tests' })).toHaveCount(0);
});

test('the Gym page shows every week and can repeat one', async ({ page }) => {
  await openOn(page, '2027-01-04T10:00:00Z');
  await saved(page);
  await page.goto('/workouts');
  await expect(page.getByRole('heading', { name: 'Week 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Week 3, from/ }).click();
  await expect(page.getByRole('heading', { name: 'Week 3, lighter' })).toBeVisible();
  await expect(page.getByRole('tabpanel')).toContainText('2 × 10 each');
  await expect(page.getByRole('button', { name: 'Mark done' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Week 1, from/ }).click();
  await page.getByRole('button', { name: 'Repeat this week' }).click();
  await expect(page.getByRole('button', { name: 'Week 1, again, from Mon 11 Jan' })).toBeVisible();
  await page.getByRole('button', { name: 'Don’t repeat it' }).click();
  await expect(page.getByRole('button', { name: /again, from/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'When to stop' }).click();
  await expect(page.getByText('Stop if it hurts.')).toBeVisible();
  await page.getByRole('tab', { name: 'Guide' }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Tests' })).toBeFocused();
});

test('meals tick off against the target, and shopping stays ticked', async ({ page }, info) => {
  await openOn(page, '2027-01-04T10:00:00Z');
  const food = card(page, 'Food');
  await expect(food).toContainText('0 of 1,000 kcal');
  await food.getByRole('checkbox', { name: 'Soup, eaten' }).click();
  await expect(food).toContainText('500 of 1,000 kcal');
  await food.screenshot({ path: `playwright-report/screens/food-card-${info.project.name}.png` });
  await saved(page);
  await page.goto('/food#shopping');
  await expect(page.getByText('€2.68')).toBeVisible();
  await page.getByRole('checkbox', { name: /^Beans/ }).click();
  await expect(page.getByText('1 left to buy')).toBeVisible();
  await page.getByRole('button', { name: /^Week 2/ }).click();
  await expect(page.getByText('2 left to buy')).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /^Beans/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('tab', { name: 'Week menu' }).click();
  await page.getByRole('button', { name: 'Show the next week' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Stew');
});

for (const [path, tabs] of [['workouts', ['week', 'run', 'tests', 'guide', 'own']], ['food', ['today', 'menu', 'shopping', 'cooking']]] as const)
  test(`every ${path} tab is readable and fits the screen`, async ({ page }, info) => {
    await openOn(page, '2027-01-04T10:00:00Z');
    await saved(page);
    for (const tab of tabs) {
      await page.goto('about:blank');
      await page.goto(`/${path}#${tab}`);
      await expect(page.locator(`#tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
      expect.soft((await contrast(page, 'body')).filter((r) => r.worst < r.needed), tab).toEqual([]);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), tab).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `playwright-report/screens/${path}-${tab}-${info.project.name}.png` });
    }
  });
