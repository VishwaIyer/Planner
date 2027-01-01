import { contrast } from './contrast';
import { expect, test, type Page } from '@playwright/test';
import type { NotionReply } from '../src/lib/domain/notionFeed';
import { newTask } from '../src/lib/domain/tasks';
import { getWeekKeys, shortDay } from '../src/lib/domain/dayPlan';
import { addDaysDateKey } from '../src/lib/domain/recall';
import type { SecondBrainState } from '../src/lib/schemas';
import { createInitialSecondBrainState } from '../src/lib/store/seedDefaults';

const NOW = '2027-01-01T09:00:00Z';

type Patch = (s: SecondBrainState) => SecondBrainState;

/** One course whose only section holds Step 1, Step 2 and so on. */
const course = (minutes: number[]): Patch => (s) => ({
  ...s,
  courses: [{
    id: 'c-test', name: 'Test course', goalId: null, category: 'ai', driveUrl: '', sourceFile: '', notes: '',
    createdAt: NOW, updatedAt: NOW, sections: [{ id: 'p1', title: 'Part one', order: 0 }],
  }],
  tasks: minutes.map((estimateMinutes, i) => newTask(
    { id: `s${i + 1}`, title: `Step ${i + 1}`, estimateMinutes, courseId: 'c-test', sectionId: 'p1', courseOrder: i }, NOW)),
});

/** Each test gets a fresh browser profile, so this never touches real saved data. */
async function openWith(page: Page, ...patches: Patch[]) {
  const state = patches.reduce((s, patch) => patch(s), createInitialSecondBrainState(NOW));
  await page.addInitScript((raw) => {
    if (!localStorage.getItem('second-brain-2027-state-v1')) {
      localStorage.setItem('second-brain-2027-state-v1', raw);
    }
  }, JSON.stringify(state));
  await page.goto('/');
  await expect(page.getByText('Veni Vidi Vici')).toBeVisible();
}

const dublinToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(new Date());

/** One habit, already done today, so the sun is fully up. */
const sunUp = (scene: 'sunrise' | 'art' | 'sunset') => (s: SecondBrainState): SecondBrainState => ({
  ...s,
  settings: { ...s.settings, dashboardBackground: scene },
  habits: [{ id: 'h1', title: 'Test habit', weekdays: [0, 1, 2, 3, 4, 5, 6], archived: false, createdAt: NOW }],
  habitLogs: [{ id: `h1_${dublinToday()}`, habitId: 'h1', dateKey: dublinToday() }],
});

const problems = new WeakMap<Page, string[]>();

/** Stands in for Notion, so tests never read the real workspace. */
const mockNotion = (page: Page, reply: NotionReply) =>
  page.route(/\/api\/notion/, (route) => route.fulfill({ json: reply }));

test.beforeEach(async ({ page }) => {
  await mockNotion(page, { status: 'not_connected' });
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
  page.on('pageerror', (e) => list.push(String(e)));
});

test.afterEach(async ({ page }) => {
  expect(problems.get(page)).toEqual([]);
});

const day = (page: Page, dateKey = dublinToday()) => page.getByTestId(`day-${dateKey}`);
const planner = (page: Page) => page.getByRole('region', { name: 'Weekly planner', exact: true });
const nextMonday = () => addDaysDateKey(getWeekKeys(dublinToday())[0]!, 7);

/** Opens the day's Add task panel, adds each task, and closes it. */
async function addTo(page: Page, titles: string[], dateKey = dublinToday()) {
  await page.getByRole('button', { name: `Add task to ${shortDay(dateKey)}` }).click();
  const sheet = page.getByRole('dialog', { name: /^Add to/ });
  await sheet.getByRole('button', { name: /^Test course/ }).click();
  for (const title of titles) {
    await sheet.getByRole('button', { name: `Add ${title} to ${shortDay(dateKey)}` }).click();
    await expect(sheet.getByTestId('task-row').filter({ hasText: title })).toContainText('Added');
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  for (const title of titles) await expect(day(page, dateKey)).toContainText(title);
}

test('starts empty, shows every card and never scrolls sideways', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByText('Veni Vidi Vici')).toBeVisible();
  for (const name of [
    'Clock', 'Weekly planner', 'Habits and food', 'Morning Gyan', 'One concept a day', 'Hybrid training and gym',
    'Chess', 'Courses', 'My content', 'BrewNova', 'Claude and Duet', 'Papers, projects and notes', 'takeUforward',
  ]) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
  await expect(page.locator('[data-testid^="day-2"]')).toHaveCount(7);
  await expect(day(page)).toHaveAttribute('aria-current', 'date');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.screenshot({ path: `playwright-report/screens/home-${info.project.name}.png` });
  await page.screenshot({ path: `playwright-report/screens/home-full-${info.project.name}.png`, fullPage: true });
});

test('drags a task to another day', async ({ page }, info) => {
  await openWith(page, course([30, 45]));
  // Next week always has seven days to drop on.
  await page.getByRole('button', { name: 'Next week' }).click();
  const [mon, tue] = [nextMonday(), addDaysDateKey(nextMonday(), 1)];
  await addTo(page, ['Step 1', 'Step 2'], mon);
  await day(page, mon).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const handle = (await page.getByRole('button', { name: 'Reorder Step 1' }).boundingBox())!;
  const to = (await day(page, tue).boundingBox())!;
  const start = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  if (info.project.name.startsWith('mobile')) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await touch('touchStart', start);
    await page.waitForTimeout(300); // longer than the press-and-hold delay
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', { x: start.x + ((end.x - start.x) * i) / 8, y: start.y + ((end.y - start.y) * i) / 8 });
    }
    await touch('touchEnd');
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();
  }
  await expect(day(page, tue)).toContainText('Step 1');
  await expect(day(page, mon)).not.toContainText('Step 1');
  await expect(day(page, mon)).toContainText('Step 2');
});

test('adds, reorders, finishes, moves and removes by keyboard, and survives a refresh', async ({ page }) => {
  await openWith(page, course([30, 45, 60]));
  await page.getByRole('button', { name: `Add task to ${shortDay(dublinToday())}` }).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: /^Add to/ });
  await sheet.getByRole('button', { name: /^Test course/ }).focus();
  await page.keyboard.press('Enter');
  for (const n of [1, 2]) {
    await sheet.getByRole('button', { name: `Add Step ${n} to` }).focus();
    await page.keyboard.press('Enter');
    await expect(sheet.getByRole('status').filter({ hasText: `Added Step ${n}` })).toBeVisible();
  }
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Reorder Step 2' }).focus();
  await page.keyboard.press('Space');
  // The screen reader announcement says when each move has landed.
  const announced = page.locator('[id^="DndLiveRegion"]');
  await expect(announced).toContainText('moved over');
  const before = await announced.innerText();
  await page.keyboard.press('ArrowUp');
  await expect(announced).not.toHaveText(before);
  await page.keyboard.press('Space');
  const first = day(page).getByTestId('day-task').first();
  await expect(first).toContainText('Step 2');

  await day(page).getByRole('checkbox', { name: 'Step 1, done' }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Step 1, done' })).toBeChecked();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(first).toContainText('Step 2');
  await expect(page.getByRole('checkbox', { name: 'Step 1, done' })).toBeChecked();

  // The Move button does what dragging does.
  await page.getByRole('button', { name: 'Move Step 2', exact: true }).focus();
  await page.keyboard.press('Enter');
  const move = page.getByRole('dialog', { name: 'Move to another day' });
  await move.getByRole('button', { name: new RegExp(`^${shortDay(nextMonday())}`) }).focus();
  await page.keyboard.press('Enter');
  await expect(day(page)).not.toContainText('Step 2');
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(day(page, nextMonday())).toContainText('Step 2');
  await page.getByRole('button', { name: 'Move Step 2', exact: true }).click();
  await move.getByRole('button', { name: `Take off ${shortDay(nextMonday())}` }).click();
  await expect(day(page, nextMonday())).not.toContainText('Step 2');
});

test('searches every task from the week, and makes a new one', async ({ page }, info) => {
  await openWith(page, course(Array.from({ length: 60 }, () => 30)));
  await day(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.getByRole('button', { name: `Add task to ${shortDay(dublinToday())}` }).click();
  const sheet = page.getByRole('dialog', { name: /^Add to/ });
  const search = sheet.getByRole('searchbox', { name: 'Search all tasks' });
  if (info.project.name.startsWith('desktop')) {
    // The sidebar stays put behind the panel, even on a scrolled page.
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.querySelector('aside')?.getBoundingClientRect().top)).toBe(0);
  }
  await search.fill('step');
  await expect(sheet.getByText('60 tasks found')).toBeVisible();
  await expect(sheet.getByTestId('task-row')).toHaveCount(50);
  await sheet.getByRole('button', { name: 'Show 10 more of 10' }).click();
  await expect(sheet.getByTestId('task-row')).toHaveCount(60);
  await page.screenshot({ path: `playwright-report/screens/add-task-${info.project.name}.png` });
  await search.fill('step 57');
  await sheet.getByRole('button', { name: 'Add Step 57 to' }).click();
  await search.fill('Call the bank 20m');
  await sheet.getByRole('button', { name: 'Add “Call the bank” as a new task' }).click();
  await expect(sheet).toContainText('50m of');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(day(page)).toContainText('Step 57');
  await expect(day(page)).toContainText('Call the bank');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('asks what to take off when the day is full', async ({ page }) => {
  await openWith(page, course([180, 180, 180]), (s) => ({
    ...s, settings: { ...s.settings, weekdayCapacitiesMinutes: [360, 360, 360, 360, 360, 360, 360] as [number, number, number, number, number, number, number] },
  }));
  await addTo(page, ['Step 1', 'Step 2']);
  await page.getByRole('button', { name: `Add task to ${shortDay(dublinToday())}` }).click();
  await page.getByRole('button', { name: /^Test course/ }).click();
  await page.getByRole('button', { name: 'Add Step 3 to' }).click();
  const dialog = page.getByRole('dialog', { name: 'Today is full' });
  await expect(dialog.getByRole('button', { name: 'Take off and add' })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: /Step 1/ }).check();
  await dialog.getByRole('button', { name: 'Take off and add' }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(day(page)).toContainText('Step 3');
  await expect(day(page)).not.toContainText('Step 1');
});

test('task names keep their room at every width', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'sets its own widths');
  await openWith(page, course([30, 45]));
  await addTo(page, ['Step 1', 'Step 2']);
  for (const width of [390, 660, 794, 1024, 1204, 1440]) {
    await page.setViewportSize({ width, height: 912 });
    await expect.poll(async () => (await page.getByRole('button', { name: /^Step 1\s*30m/ }).boundingBox())?.width ?? 0, `${width} wide`)
      .toBeGreaterThan(140);
    if (width === 1204) await planner(page).screenshot({ path: 'playwright-report/screens/planner-1204.png' });
  }
});

test('brings back what earlier days left unfinished', async ({ page }) => {
  const earlier = addDaysDateKey(dublinToday(), -8);
  await openWith(page, course([30, 45]), (s) => ({
    ...s,
    dailyPlans: { [earlier]: {
      dateKey: earlier, capacityMinutes: 360, approved: true, commitments: [], completedBlockIds: [], reflection: '', generatedAt: NOW,
      blocks: [{ taskId: 's1', startTime: '09:00', durationMinutes: 30, isTopThree: false, reason: '', score: 0 }],
    } },
  }));
  await expect(planner(page)).toContainText('1 unfinished from earlier');
  await page.getByRole('button', { name: 'Move to today' }).click();
  await expect(day(page)).toContainText('Step 1');
  await expect(planner(page)).not.toContainText('unfinished from earlier');
});

test('opens a course in Tasks, ticks a concept and filters', async ({ page }, info) => {
  await openWith(page, course([30, 45, 90]));
  await page.goto('/tasks');
  await page.getByRole('button', { name: /^Test course/ }).click();
  await page.getByRole('checkbox', { name: 'Step 1, finished' }).click();
  await expect(page.getByRole('button', { name: /^Test course/ })).toContainText('1/3');
  await page.getByRole('button', { name: 'Add a task here' }).click();
  await page.getByRole('textbox', { name: 'New task in Part one' }).fill('Revise it 25m');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Test course/ })).toContainText('1/4');
  await page.getByRole('textbox', { name: 'Add a task in one line' }).fill('Buy milk 10m');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'My own tasks' })).toContainText('Buy milk');
  await page.screenshot({ path: `playwright-report/screens/tasks-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('combobox', { name: 'Filter by time' }).selectOption('long');
  await expect(page.getByTestId('task-row')).toHaveCount(1);
  await expect(page.getByTestId('task-row')).toContainText('Step 3');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Opening a task shows its details.
  await page.getByRole('button', { name: /^Step 3/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Test course, Part one.');
  await page.keyboard.press('Escape');
  // The board holds your own tasks, and course tasks once they are planned or done.
  await page.getByRole('button', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: 'To do column' })).toContainText('Buy milk');
  await expect(page.getByRole('region', { name: 'To do column' })).not.toContainText('Step 3');
  await expect(page.getByRole('region', { name: 'Done column' })).toContainText('Step 1');
  await page.getByRole('button', { name: 'Move Buy milk to Planned' }).click();
  await expect(page.getByRole('region', { name: 'Planned column' })).toContainText('Buy milk');
  await page.screenshot({ path: `playwright-report/screens/board-${info.project.name}.png`, fullPage: true });
});

test('keeps habits, water, meals and links', async ({ page }) => {
  await openWith(page);
  await page.getByRole('textbox', { name: 'New habit' }).fill('Read 20 pages');
  await page.getByRole('button', { name: 'Add habit' }).click();
  await page.getByRole('checkbox', { name: 'Read 20 pages, done today' }).click();
  await expect(page.getByText('1 day', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'One glass more' }).click();

  await page.getByRole('button', { name: 'Add link for Muse' }).click();
  await page.getByRole('textbox', { name: 'Address for Muse' }).fill('example.com/muse');
  await page.getByRole('button', { name: 'Save links' }).click();
  await expect(page.getByRole('link', { name: 'Muse' })).toHaveAttribute('href', 'https://example.com/muse');

  await page.waitForTimeout(300);
  await page.goto('/habits');
  const log = page.getByRole('form', { name: 'Log a meal' });
  await log.getByLabel('Meal').fill('Dal and rice');
  await log.getByLabel('Calories, optional').fill('520');
  await log.getByRole('button', { name: 'Log meal' }).click();
  await expect(page.getByText('Total 520 kcal')).toBeVisible();
  await page.waitForTimeout(300);
  await page.goto('/');
  await expect(page.getByText('1 meal logged, 520 kcal')).toBeVisible();
  await expect(page.getByText('1 glass water')).toBeVisible();
});

test('keeps working offline and keeps every layout available', async ({ page, context }) => {
  await openWith(page, course([30]));
  await context.setOffline(true);
  await addTo(page, ['Step 1']);
  await expect(day(page)).toContainText('Step 1');
  await context.setOffline(false);
  // Next.js logs failed link preloads while offline; anything else is still a failure.
  const list = problems.get(page) ?? [];
  const unexpected = list.filter((m) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch RSC payload/.test(m));
  expect(unexpected).toEqual([]);
  list.length = 0;
  await page.waitForTimeout(300);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Title Card' }).click();
  await page.waitForTimeout(300);
  await page.goto('/');
  await expect(page.getByText('Step 1').first()).toBeVisible();
  await expect(page.getByText('Veni Vidi Vici')).toHaveCount(0);
});

test('proposes and approves a plan', async ({ page }) => {
  await openWith(page, course([30]));
  await addTo(page, ['Step 1']);
  await page.getByRole('button', { name: 'Move Step 1', exact: true }).click();
  await page.getByRole('button', { name: `Take off ${shortDay(dublinToday())}` }).click();
  await page.getByRole('button', { name: 'Propose a plan for today' }).click();
  await page.getByRole('button', { name: 'Approve plan' }).click();
  await expect(page.getByRole('button', { name: 'Approve plan' })).toHaveCount(0);
  await expect(day(page)).toContainText('Step 1');
});

test('shows unreadable saved data instead of replacing it silently', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('second-brain-2027-state-v1', '{"version":1,"tasks":"oops"}'));
  await page.goto('/');
  await expect(page.getByRole('alert').filter({ hasText: 'couldn’t be read' }).or(
    page.getByText("Some saved data couldn't be read."))).toBeVisible();
});

for (const [scene, patch] of [
  ['first light', undefined],
  ['full sunrise', sunUp('sunrise')],
  ['full night art', sunUp('art')],
  ['full sunset', sunUp('sunset')],
] as const)
for (const part of ['heading', 'cards'] as const)
test(`${part} stays readable over the artwork at ${scene}`, async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWith(page, ...(patch ? [patch] : []));
  await expect(page.getByTestId('backdrop')).toHaveAttribute('data-light', patch ? '1.00' : '0.00');
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  if (part === 'heading') await page.screenshot({ path: `playwright-report/screens/light-${scene.replaceAll(' ', '-')}-${info.project.name}.png` });
  await page.addStyleTag({ content: '.dash-backdrop-rays { animation: none !important } .dash-backdrop-light { animation: none !important; opacity: 1 !important }' });
  // The picture drifts, so measure both ends of the movement.
  const ratios = [];
  for (const end of part === 'heading' ? ['scale(1.06) translate3d(-0.8%, -0.6%, 0)', 'scale(1.11) translate3d(0.8%, 0.6%, 0)'] : []) {
    await page.addStyleTag({ content: `.dash-backdrop-image { transform: ${end} !important }` });
    await page.waitForTimeout(100);
    ratios.push(...await contrast(page, '.dash-hero'));
  }
  // Cards scroll across the sun, so check them there too.
  for (const y of part === 'cards' ? [350, 800, 1300] : []) {
    await page.evaluate((top) => scrollTo(0, top), y);
    await page.waitForTimeout(50);
    ratios.push(...await contrast(page, '.dash-panel'));
  }
  console.log(info.project.name, scene, JSON.stringify(ratios.slice(0, 20).map((r) => [r.text, r.worst])), 'lowest', Math.min(...ratios.map((r) => r.worst)));
  expect(ratios.length).toBeGreaterThan(part === 'heading' ? 10 : 20);
  expect(ratios.filter((r) => r.worst < r.needed)).toEqual([]);

  if (part === 'heading' && info.project.name.startsWith('desktop')) {
    await page.evaluate(() => scrollTo(0, 600));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
    expect((await page.getByRole('complementary', { name: 'Primary navigation' }).boundingBox())?.y).toBe(0);
  }
});

test('captures the filled dashboard and settings for review', async ({ page }, info) => {
  await openWith(page, course([30, 45, 60, 25]));
  await addTo(page, ['Step 1', 'Step 2']);
  await page.getByRole('button', { name: 'Next week' }).click();
  await addTo(page, ['Step 3'], nextMonday());
  await page.getByRole('button', { name: 'This week' }).click();
  await page.getByRole('textbox', { name: 'New habit' }).fill('Read 20 pages');
  await page.getByRole('button', { name: 'Add habit' }).click();
  await page.screenshot({ path: `playwright-report/screens/filled-${info.project.name}.png`, fullPage: true });
  await page.goto('/habits');
  await expect(page.getByRole('heading', { name: 'Habits and food' })).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/habits-${info.project.name}.png`, fullPage: true });
  await page.goto('/settings#connections');
  await expect(page.getByRole('heading', { name: 'Connections' })).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/settings-${info.project.name}.png` });
});

test('shows Notion verses, concepts and pages, and keeps them when Notion is unreachable', async ({ page }, info) => {
  const item = (kind: 'gita' | 'tech', dateKey: string) => ({
    id: kind, kind, dateKey, title: `Test ${kind} title`, reference: `Test ${kind} reference`, original: 'परीक्षण मूल',
    hindi: 'यह केवल परीक्षण का पाठ है, कोई श्लोक नहीं। '.repeat(8), english: 'Placeholder test text, not a verse. '.repeat(8),
    explanation: 'Test explanation', sourceUrl: 'https://example.com/source',
  });
  const today = dublinToday();
  await mockNotion(page, {
    status: 'ok',
    data: {
      feed: [item('gita', today), item('tech', '2026-12-30')],
      papers: [{ id: 'p', title: 'Test paper', detail: 'Reading', url: 'https://example.com/p' }],
      projects: [], notes: [], brand: [], chessnova: [], brewnova: [], missing: [],
    },
  });
  await page.goto('/');
  const gyan = page.getByRole('region', { name: 'Morning Gyan', exact: true });
  await expect(gyan).toContainText('Test gita reference');
  await expect(gyan).not.toContainText('from');
  await expect(page.getByRole('region', { name: 'One concept a day' })).toContainText('from 30 December');
  await expect(page.getByRole('link', { name: /Test paper/ })).toHaveAttribute('href', 'https://example.com/p');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await gyan.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `playwright-report/screens/notion-${info.project.name}.png`, fullPage: true });

  await gyan.getByRole('button', { name: 'Read Bhagavad Gita in full' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Test gita title' });
  await expect(dialog).toContainText('Test explanation');
  await expect(dialog.getByRole('link', { name: 'Open the source' })).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/notion-dialog-${info.project.name}.png` });
  await page.keyboard.press('Escape');

  await mockNotion(page, { status: 'unavailable' });
  await page.reload();
  await expect(gyan).toContainText('Couldn’t reach Notion');
  await expect(gyan).toContainText('Test gita reference');
});

test('checks the Notion connection from settings', async ({ page }, info) => {
  await page.goto('/settings#connections');
  await expect(page.getByText('Notion isn’t connected yet.')).toBeVisible();
  await mockNotion(page, { status: 'not_shared' });
  await page.getByRole('button', { name: 'Check connection to Notion' }).click();
  await expect(page.getByText(/can’t see your 2027 Planner page/)).toBeVisible();
  await page.screenshot({ path: `playwright-report/screens/connections-${info.project.name}.png` });
});

test('every API route refuses other sites and answers this laptop', async ({ request }) => {
  const outside: Record<string, string>[] = [{ host: 'planner.example.com' }, { 'sec-fetch-site': 'cross-site' }];
  for (const headers of outside) {
    expect((await request.get('/api/notion', { headers })).status()).toBe(403);
    expect((await request.post('/api/metadata/link', { headers, data: {} })).status()).toBe(403);
    expect((await request.post('/api/metadata/paper', { headers, data: {} })).status()).toBe(403);
  }
  expect((await request.post('/api/metadata/link', { data: {} })).status()).toBe(400);
  expect((await request.post('/api/metadata/paper', { data: {} })).status()).toBe(400);
});

test('the sun rises as tasks and habits are finished', async ({ page }, info) => {
  await openWith(page, course([30]));
  const backdrop = page.getByTestId('backdrop');
  const score = page.getByTestId('day-score');
  await expect(backdrop).toHaveAttribute('data-light', '0.00');
  await expect(score).toContainText('Open');
  await addTo(page, ['Step 1']);
  await page.getByRole('textbox', { name: 'New habit' }).fill('Read');
  await page.getByRole('button', { name: 'Add habit' }).click();
  await expect(score).toContainText('2 to do');
  await expect(score).not.toContainText('%');

  await page.getByRole('checkbox', { name: 'Read, done today' }).click();
  await expect(score).toContainText('50%');
  await expect(backdrop).toHaveAttribute('data-light', '0.50');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `playwright-report/screens/light-half-${info.project.name}.png` });
  await day(page).getByRole('checkbox', { name: 'Step 1, done' }).click();
  await expect(backdrop).toHaveAttribute('data-light', '1.00');
  await expect(score).toContainText('All done');
});

test('runs a 25 minute focus session and logs it', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await openWith(page, course([60]));
  await addTo(page, ['Step 1']);
  const clock = page.getByRole('region', { name: 'Clock', exact: true });
  await expect(clock).toContainText('01:00:00');
  await clock.getByRole('button', { name: '25 minutes' }).focus();
  await page.keyboard.press('Enter');
  await expect(clock.getByRole('button', { name: '25 minutes' })).toHaveAttribute('aria-pressed', 'true');
  await expect(clock).toContainText('25:00');
  await clock.screenshot({ path: `playwright-report/screens/focus-${info.project.name}.png` });

  await clock.getByRole('button', { name: 'Start focus timer' }).click();
  await page.clock.runFor(60_000);
  await expect(clock).toContainText('24:00');
  // One late tick, as in a background tab, still counts the whole minute.
  await page.clock.fastForward(60_000);
  await page.clock.runFor(1000);
  await expect(clock).toContainText('22:59');
  // A long gap means the laptop slept, so it isn't counted.
  await page.clock.fastForward(3_600_000);
  await expect(clock).toContainText(/22:5\d/);
  await page.clock.runFor(23 * 60_000);
  await expect(clock).toContainText('25 minutes done. Log it.');
  await clock.screenshot({ path: `playwright-report/screens/focus-done-${info.project.name}.png` });
  await clock.getByRole('button', { name: 'Log session and reset timer' }).click();
  await clock.getByRole('button', { name: '25 minutes' }).click(); // back to the task's own estimate
  await expect(clock).toContainText('35:00');
});

test('opens saved channels from the content cards and lists what is inside Notion', async ({ page }, info) => {
  await mockNotion(page, {
    status: 'ok',
    data: { feed: [], papers: [], projects: [], notes: [], brand: [], missing: [],
      chessnova: [{ id: 'c', title: 'Test openings', detail: '', url: 'https://example.com/c' }],
      brewnova: [{ id: 'b', title: 'Test board', detail: '', url: 'https://example.com/b' }] },
  });
  await page.goto('/');
  const mine = page.getByRole('region', { name: 'My content', exact: true });
  await mine.getByRole('button', { name: 'Add link for Chess', exact: true }).click();
  await page.getByLabel('Address for Chess', { exact: true }).fill('instagram.com/test.chess/');
  await page.getByRole('button', { name: 'Save links' }).click();
  await page.waitForTimeout(300);
  for (const path of ['/', '/content']) {
    await page.goto(path);
    // Each Instagram account sits with its own Notion page.
    const chess = mine.getByRole('region', { name: 'ChessNova', exact: true });
    await expect(chess.getByRole('link', { name: 'Chess', exact: true })).toHaveAttribute('href', 'https://instagram.com/test.chess/');
    await expect(chess.getByRole('link', { name: 'ChessNova in Notion' })).toHaveAttribute('href', /4042955682d3809e8192e492c686e463/);
    await expect(chess.getByRole('link', { name: 'Test openings' })).toBeVisible();
    await expect(
      mine.getByRole('region', { name: 'Personal brand', exact: true }).getByRole('link', { name: 'Personal Brand OS' }),
    ).toBeVisible();
    const brew = page.getByRole('region', { name: 'BrewNova', exact: true });
    await expect(brew.getByRole('link', { name: 'Test board' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await mine.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `playwright-report/screens/content-${path === '/' ? 'home' : 'page'}-${info.project.name}.png` });
  }
});
