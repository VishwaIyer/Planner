import { contrast } from './contrast';
import { expect, test, type Page } from '@playwright/test';
import type { NotionReply } from '../src/lib/domain/notionFeed';
import { newTask } from '../src/lib/domain/tasks';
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
const sunUp = (scene: 'sunrise' | 'art' | 'sunset', day?: string) => (s: SecondBrainState): SecondBrainState => ({
  ...s,
  settings: { ...s.settings, dashboardBackground: scene },
  habits: [{ id: 'h1', title: 'Test habit', weekdays: [0, 1, 2, 3, 4, 5, 6], archived: false, createdAt: NOW }],
  habitLogs: [{ id: `h1_${day ?? dublinToday()}`, habitId: 'h1', dateKey: day ?? dublinToday() }],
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

const day = (page: Page) => page.getByTestId('today');
const planner = (page: Page) => page.getByRole('region', { name: 'Weekly planner', exact: true });
const openSheet = async (page: Page) => {
  await page.getByRole('button', { name: 'Add from Tasks' }).click();
  return page.getByRole('dialog', { name: 'Add to today' });
};

/** Adds tasks of the test course to today, from the planner's own panel. */
async function addTo(page: Page, titles: string[]) {
  const sheet = await openSheet(page);
  await sheet.getByRole('button', { name: /^Test course/ }).click();
  for (const title of titles) {
    await sheet.getByRole('button', { name: `Add ${title} to today` }).click();
    await expect(sheet.getByTestId('task-row').filter({ hasText: title })).toContainText('Added');
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  for (const title of titles) await expect(day(page)).toContainText(title);
}

test('starts empty, shows every card and never scrolls sideways', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByText('Veni Vidi Vici')).toBeVisible();
  for (const name of [
    'Deep focus', 'Weekly planner', 'Habits and food', 'Morning Gyan', 'One concept a day', 'Hybrid training and gym',
    'Chess', 'Courses', 'The Artistic Vagabond', 'Chess with a Hoodie', 'Grow with Vishi', 'Papers, projects and notes', 'takeUforward',
  ]) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('region', { name: 'Claude and Duet' })).toHaveCount(0);
  await expect(page.getByRole('timer', { name: /Dublin time/ })).toBeVisible();
  await expect(day(page)).toContainText('Nothing planned yet');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.screenshot({ path: `playwright-report/screens/home-${info.project.name}.png` });
  await page.screenshot({ path: `playwright-report/screens/home-full-${info.project.name}.png`, fullPage: true });
});

test('adds a task in Tasks, then moves it to the Weekly planner', async ({ page }, info) => {
  await openWith(page, course([30]));
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add a task' });
  await expect(form.getByRole('button', { name: 'Add task' })).toBeDisabled();
  await form.getByLabel('Task', { exact: true }).fill('Buy milk');
  await form.getByLabel('Minutes').fill('10');
  await page.screenshot({ path: `playwright-report/screens/new-task-${info.project.name}.png` });
  await form.getByRole('button', { name: 'Add task' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'My own tasks' })).toContainText('Buy milk');

  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await form.getByLabel('Task', { exact: true }).fill('Extra reading');
  await form.getByLabel('Put it in').selectOption({ label: 'Test course' });
  await page.keyboard.press('Tab');
  await form.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('button', { name: /^Test course/ }).click();
  await expect(page.getByRole('region', { name: 'Part one' })).toContainText('Extra reading');

  // Nothing reaches the planner until you move it there.
  await page.waitForTimeout(800);
  await page.goto('/');
  await expect(day(page)).toContainText('Nothing planned yet');
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Add Buy milk to today' }).click();
  await expect(page.getByRole('button', { name: 'Take Buy milk off today' })).toContainText('In planner');
  await page.waitForTimeout(800);
  await page.goto('/');
  await expect(day(page)).toContainText('Buy milk');
  await expect(day(page)).not.toContainText('Extra reading');
});

test('drags a task up the day', async ({ page }, info) => {
  await openWith(page, course([30, 45]));
  await addTo(page, ['Step 1', 'Step 2']);
  await day(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const handle = (await page.getByRole('button', { name: 'Reorder Step 2' }).boundingBox())!;
  const first = page.getByTestId('day-task').first();
  const to = (await first.boundingBox())!;
  const start = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  const end = { x: start.x, y: to.y + 8 };
  if (info.project.name.startsWith('mobile')) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await touch('touchStart', start);
    await page.waitForTimeout(300); // longer than the press-and-hold delay
    for (let i = 1; i <= 8; i++) await touch('touchMove', { x: start.x, y: start.y + ((end.y - start.y) * i) / 8 });
    await touch('touchEnd');
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();
  }
  await expect(first).toContainText('Step 2');
});

test('adds, reorders, finishes and removes by keyboard, and survives a refresh', async ({ page }) => {
  await openWith(page, course([30, 45, 60]));
  await page.getByRole('button', { name: 'Add from Tasks' }).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Add to today' });
  await sheet.getByRole('button', { name: /^Test course/ }).focus();
  await page.keyboard.press('Enter');
  for (const n of [1, 2]) {
    await sheet.getByRole('button', { name: `Add Step ${n} to today` }).focus();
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
  const first = page.getByTestId('day-task').first();
  await expect(first).toContainText('Step 2');

  await page.getByRole('checkbox', { name: 'Step 1, done' }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Step 1, done' })).toBeChecked();
  await page.waitForTimeout(800);
  await page.reload();
  await expect(first).toContainText('Step 2');
  await expect(page.getByRole('checkbox', { name: 'Step 1, done' })).toBeChecked();
  for (const n of [1, 2]) await page.getByRole('button', { name: `Take Step ${n} off today` }).click();
  await expect(day(page)).toContainText('Nothing planned yet');
});

test('searches every task from the planner, and makes a new one', async ({ page }, info) => {
  await openWith(page, course(Array.from({ length: 60 }, () => 30)));
  await day(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  const sheet = await openSheet(page);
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
  await sheet.getByRole('button', { name: 'Add Step 57 to today' }).click();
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
  await openSheet(page);
  await page.getByRole('button', { name: /^Test course/ }).click();
  await page.getByRole('button', { name: 'Add Step 3 to today' }).click();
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
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task', { exact: true }).fill('Buy milk 10m');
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
  // The board holds your own tasks, and course tasks once they are in the planner or done.
  await page.getByRole('button', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: 'To do column' })).toContainText('Buy milk');
  await expect(page.getByRole('region', { name: 'To do column' })).not.toContainText('Step 3');
  await expect(page.getByRole('region', { name: 'Done column' })).toContainText('Step 1');
  await page.getByRole('button', { name: 'Move Buy milk to Today' }).click();
  await expect(page.getByRole('region', { name: 'Today column' })).toContainText('Buy milk');
  await page.screenshot({ path: `playwright-report/screens/board-${info.project.name}.png`, fullPage: true });
});

test('keeps habits, water, meals and links', async ({ page }) => {
  await openWith(page);
  await page.getByRole('textbox', { name: 'New habit' }).fill('Read 20 pages');
  await page.getByRole('button', { name: 'Add habit' }).click();
  await page.getByRole('checkbox', { name: 'Read 20 pages, done today' }).click();
  await expect(page.getByText('1 day', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'One glass more' }).click();

  await page.getByRole('region', { name: 'Grow with Vishi' }).getByRole('button', { name: 'Add link for Muse chat' }).click();
  await page.getByRole('textbox', { name: 'Address for Muse chat' }).fill('example.com/muse');
  await page.getByRole('button', { name: 'Save links' }).click();
  await expect(page.getByRole('link', { name: 'Muse chat' })).toHaveAttribute('href', 'https://example.com/muse');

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
  await page.getByRole('button', { name: 'Take Step 1 off today' }).click();
  await page.getByRole('button', { name: 'Propose a plan' }).click();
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

// Weekends give the longest line on the artwork, so readability is always checked on a Saturday.
const SATURDAY = '2027-01-02';

for (const [scene, patch] of [
  ['first light', undefined],
  ['full sunrise', sunUp('sunrise', SATURDAY)],
  ['full night art', sunUp('art', SATURDAY)],
  ['full sunset', sunUp('sunset', SATURDAY)],
] as const)
for (const part of ['heading', 'cards'] as const)
test(`${part} stays readable over the artwork at ${scene}`, async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(`${SATURDAY}T10:00:00Z`));
  await openWith(page, ...(patch ? [patch] : []));
  await expect(page.getByTestId('backdrop')).toHaveAttribute('data-light', patch ? '1.00' : '0.00');
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  if (part === 'heading') await page.screenshot({ path: `playwright-report/screens/light-${scene.replaceAll(' ', '-')}-${info.project.name}.png` });
  await page.addStyleTag({ content: '.dash-backdrop-rays { animation: none !important } .dash-backdrop-light { animation: none !important; opacity: 1 !important }' });
  // The picture drifts, so measure both ends of the movement.
  const ratios = [];
  for (const end of part === 'heading' ? ['scale(1.06) translate3d(-0.8%, -0.6%, 0)', 'scale(1.11) translate3d(0.8%, 0, 0)'] : []) {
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
    id: kind, kind, dateKey, title: `Test ${kind} title`, reference: `Test ${kind} reference`, english: 'Placeholder test text, not a verse. '.repeat(8),
    explanation: 'Test explanation', sourceUrl: 'https://example.com/source',
  });
  const today = dublinToday();
  await mockNotion(page, {
    status: 'ok',
    data: {
      feed: [item('gita', today), item('tech', '2026-12-30')],
      papers: [{ id: 'p', title: 'Test paper', detail: 'Reading', url: 'https://example.com/p' }],
      projects: [], notes: [], brand: [], chessnova: [], missing: [],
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

test('runs a deep focus session on a task and logs it', async ({ page }, info) => {
  await page.clock.install();
  await openWith(page, course([60]));
  await addTo(page, ['Step 1']);
  const focus = page.getByRole('region', { name: 'Deep focus', exact: true });
  await expect(focus).toContainText('50:00');
  await focus.getByRole('button', { name: '25 minutes' }).focus();
  await page.keyboard.press('Enter');
  await expect(focus.getByRole('button', { name: '25 minutes' })).toHaveAttribute('aria-pressed', 'true');
  await expect(focus.getByLabel('What to focus on')).toHaveValue('s1');
  await focus.screenshot({ path: `playwright-report/screens/focus-${info.project.name}.png` });

  await focus.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.runFor(60_000);
  await expect(focus).toContainText(/2(4:00|3:5\d)/);
  await focus.getByRole('button', { name: 'Pause' }).click();
  await expect(focus).toContainText('Paused');
  const left = focus.getByRole('timer');
  const paused = await left.innerText();
  await page.clock.runFor(60_000);
  await expect(left).toHaveText(paused);
  await focus.getByRole('button', { name: 'Resume' }).click();
  await page.clock.runFor(60_000);
  await expect(focus).toContainText(/2(3:00|2:5\d)/);
  await focus.screenshot({ path: `playwright-report/screens/focus-running-${info.project.name}.png` });
  // A long gap means the laptop slept: it pauses instead of counting it.
  await page.clock.fastForward(3_600_000);
  await expect(focus).toContainText('Paused');
  await expect(focus).toContainText(/2(3:00|2:5\d)/);
  await focus.getByRole('button', { name: 'Resume' }).click();
  // One late tick a minute, as in a hidden tab, still counts every minute.
  for (let i = 0; i < 24; i++) await page.clock.fastForward(60_000);
  await expect(focus).toContainText('Session complete');
  await focus.screenshot({ path: `playwright-report/screens/focus-done-${info.project.name}.png` });
  await focus.getByRole('button', { name: 'Log 25m' }).click();
  await expect(focus).toContainText('25m focused today');
  await expect(focus).toContainText('25:00');
});

test('deep focus needs no task and keeps going across pages and a refresh', async ({ page }) => {
  await page.goto('/');
  const focus = page.getByRole('region', { name: 'Deep focus', exact: true });
  await focus.getByRole('button', { name: 'Open, no end time' }).click();
  await focus.getByRole('button', { name: 'Start focus' }).click();
  await expect(focus).toContainText('No particular task');
  await page.evaluate(() => history.pushState(null, '', '/guides')); // leaves without reloading
  await page.waitForTimeout(1500);
  await page.goto('/');
  await expect(focus).toContainText('Focusing now');
  await expect(focus.getByRole('timer')).toHaveText(/00:0[1-9]/);
  await focus.getByRole('button', { name: 'Cancel' }).click();
  await expect(focus).toContainText('Ready when you are');
  await page.reload();
  await expect(focus).toContainText('Ready when you are');
});

test.describe('living wallpaper', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  test.slow(); // The test browser has no graphics chip, so it paints the moving picture in software.

  test('the same picture moves, and finishing something sends an arrow into the sun', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await openWith(page, course([30]));
    const scene = page.getByTestId('living-scene');
    await expect(page.locator('[data-testid=backdrop] img').first()).toHaveAttribute('src', '/backgrounds/trinity-sunrise.webp');
    await expect(scene).toHaveAttribute('data-live', /full|light/);
    await expect(scene).not.toHaveAttribute('data-arrows');
    await page.addStyleTag({ content: '.dash-backdrop-image, .dash-backdrop-rays, .dash-backdrop-light { animation: none !important }' });
    const first = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 400 } });
    await page.waitForTimeout(600);
    expect(first.equals(await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 400 } }))).toBe(false);

    await page.getByRole('textbox', { name: 'New habit' }).fill('Read');
    await page.getByRole('button', { name: 'Add habit' }).click();
    await page.getByRole('region', { name: 'Deep focus', exact: true }).getByRole('button', { name: 'Start focus' }).click();
    await page.getByRole('checkbox', { name: 'Read, done today' }).click();
    await expect(scene).toHaveAttribute('data-arrows', '1');
    await page.evaluate(() => scrollTo(0, 0));
    for (const n of [1, 2, 3]) {
      await page.waitForTimeout(350);
      await page.screenshot({ path: `playwright-report/screens/live-${n}-${info.project.name}.png` });
    }
    await page.getByRole('checkbox', { name: 'Read, done today' }).click(); // undoing it sends nothing
    await expect(scene).toHaveAttribute('data-arrows', '1');
    expect(errors).toEqual([]);
  });

  for (const full of [false, true])
  test(`text stays readable while the picture moves ${full ? 'in full sun' : 'at first light'}`, async ({ page }, info) => {
    await openWith(page, ...(full ? [sunUp('sunrise')] : []));
    await expect(page.getByTestId('living-scene')).toHaveAttribute('data-live', /full|light/);
    await page.addStyleTag({ content: '[data-testid=living-scene] canvas, [data-testid=living-air] canvas { visibility: visible !important }' });
    const ratios = [];
    for (let i = 0; i < 3; i++) {
      ratios.push(...await contrast(page, '.dash-hero'));
      await page.waitForTimeout(700);
    }
    await page.evaluate(() => scrollTo(0, 400));
    ratios.push(...await contrast(page, '.dash-panel'));
    console.log(info.project.name, 'live', full, 'lowest', Math.min(...ratios.map((r) => r.worst)));
    expect(ratios.filter((r) => r.worst < r.needed)).toEqual([]);
  });
});

test('the wallpaper stays still for anyone who asked for less motion', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('living-scene')).toHaveAttribute('data-live', 'still');
});

test('each account has its own card, and keeps the links pasted into it', async ({ page }, info) => {
  await mockNotion(page, {
    status: 'ok',
    data: { feed: [], papers: [], projects: [], notes: [], missing: [],
      chessnova: [{ id: 'c', title: 'Test openings', detail: '', url: 'https://example.com/c' }],
      brand: [{ id: 'b', title: 'Test board', detail: '', url: 'https://example.com/b' }] },
  });
  await page.goto('/');
  const card = (name: string) => page.getByRole('region', { name, exact: true });
  const [vagabond, chess, vishi] = [card('The Artistic Vagabond'), card('Chess with a Hoodie'), card('Grow with Vishi')];
  const accounts: Array<[typeof chess, string]> = [[vagabond, 'vagabond'], [chess, 'chess'], [vishi, 'vishi']];
  for (const [account, slug] of accounts) {
    await account.getByRole('button', { name: 'Add link for Claude project' }).click();
    await page.getByLabel('Address for Claude project').fill(`claude.ai/project/${slug}`);
    await page.getByRole('button', { name: 'Save links' }).click();
  }
  await page.waitForTimeout(300);
  for (const path of ['/', '/content']) {
    await page.goto(path);
    for (const [account, slug] of accounts) {
      await expect(account.getByRole('link', { name: 'Claude project' })).toHaveAttribute('href', `https://claude.ai/project/${slug}`);
      await expect(account.getByRole('button', { name: 'Add link for Instagram' })).toBeVisible();
      await expect(account.getByRole('button', { name: 'Add link for Muse chat' })).toBeVisible();
    }
    await expect(vagabond.getByRole('button', { name: 'Add link for Notion page' })).toBeVisible();
    await expect(vagabond.getByRole('button', { name: 'Add link for LinkedIn' })).toBeVisible();
    await expect(chess.getByRole('link', { name: 'Notion page' })).toHaveAttribute('href', /4042955682d3809e8192e492c686e463/);
    await expect(chess.getByRole('link', { name: 'Test openings' })).toBeVisible();
    await expect(vishi.getByRole('link', { name: 'Notion page' })).toHaveAttribute('href', /3f62955682d3801db412eaf4bf7d7e0b/);
    await expect(vishi.getByRole('link', { name: 'Gemini chat' })).toBeVisible();
    await expect(vishi.getByRole('link', { name: 'Test board' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await vagabond.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `playwright-report/screens/content-${path === '/' ? 'home' : 'page'}-${info.project.name}.png` });
  }
});

test('BrewNova sits with the other Notion links, wherever it was saved', async ({ page }, info) => {
  await mockNotion(page, { status: 'not_connected' });
  await openWith(page, (s) => ({
    ...s,
    quickLinks: [
      { id: 'ql-notion-brewnova', label: 'BrewNova in Notion', url: 'https://example.com/brew', group: 'content' },
      ...s.quickLinks.filter((l) => l.id !== 'ql-notion-brewnova'),
    ],
  }));
  const card = page.getByRole('region', { name: 'Papers, projects and notes', exact: true });
  await expect(card.locator('a.dash-tile')).toHaveText(['Research papers', 'Tech projects', 'Course notes', 'BrewNova in Notion']);
  await expect(card.getByRole('link', { name: 'BrewNova in Notion' })).toHaveAttribute('href', 'https://example.com/brew');
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: `playwright-report/screens/notion-card-${info.project.name}.png` });
});

test('the Chess card opens Chess.com', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('region', { name: 'Chess', exact: true });
  await expect(card.getByRole('link', { name: 'Chess.com' })).toHaveAttribute('href', 'https://www.chess.com/home');
  await expect(card).not.toContainText('Chess curriculum');
});

test('a bell rings when a focus session ends, even on another page after a refresh, and logging stops it', async ({ page }) => {
  // Listens to what the page sends to the speakers.
  await page.addInitScript(() => {
    const w = window as unknown as { loudness: () => number };
    const ears: AnalyserNode[] = [];
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const ear = this.context.createAnalyser();
        connect.call(this, ear);
        ears.push(ear);
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
    w.loudness = () => Math.max(0, ...ears.slice(-1).map((ear) => {
      const wave = new Float32Array(ear.fftSize);
      ear.getFloatTimeDomainData(wave);
      return Math.max(...wave.map(Math.abs));
    }));
  });
  const loudness = () => page.evaluate(() => (window as unknown as { loudness: () => number }).loudness());
  const almostDone = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('deep-focus-v1')!);
    localStorage.setItem('deep-focus-v1', JSON.stringify({ ...s, elapsedMs: s.minutes * 60_000 - 5000, lastTick: Date.now() }));
  });
  await page.goto('/');
  const focus = page.getByRole('region', { name: 'Deep focus', exact: true });
  await focus.getByRole('button', { name: '25 minutes' }).click();
  await focus.getByRole('button', { name: 'Start focus' }).click();
  await almostDone();
  await page.waitForTimeout(1500);
  expect(await loudness()).toBe(0);
  await expect.poll(loudness, { intervals: [100], timeout: 8000 }).toBeGreaterThan(0.3);
  await expect(focus).toContainText('Session complete');
  await focus.getByRole('button', { name: 'Log 25m' }).click();
  await expect.poll(loudness).toBeLessThan(0.01);

  await focus.getByRole('button', { name: 'Start focus' }).click();
  await page.goto('/guides');
  await almostDone();
  await page.mouse.click(700, 5); // browsers need one click after a refresh before any sound
  await expect.poll(loudness, { intervals: [100], timeout: 9000 }).toBeGreaterThan(0.3);
});

test('the Weekly planner holds Monday to Sunday, and tasks move between days', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2027-01-06T10:00:00Z')); // a Wednesday
  await openWith(page, course([30, 30]));
  const card = planner(page);
  for (const name of ['Mon 4 Jan', 'Tue 5 Jan', 'Thu 7 Jan', 'Fri 8 Jan', 'Sat 9 Jan', 'Sun 10 Jan'])
    await expect(card.getByRole('listitem', { name, exact: true })).toBeVisible();
  await expect(day(page)).toContainText('Wed 6 Today');
  await expect(card.getByRole('button', { name: 'Add task to Tue 5 Jan' })).toHaveCount(0); // a past day

  await card.getByRole('button', { name: 'Add task to Fri 8 Jan' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add to Friday 8 January' });
  await sheet.getByRole('button', { name: /^Test course/ }).click();
  await sheet.getByRole('button', { name: 'Add Step 1 to Fri 8 Jan' }).click();
  await page.keyboard.press('Escape');
  const friday = page.getByTestId('day-2027-01-08');
  await expect(friday).toContainText('Step 1');
  await expect(day(page)).toContainText('Nothing planned yet');

  await card.getByRole('button', { name: 'Move Step 1' }).click();
  await page.getByRole('dialog', { name: 'Move to another day' }).getByRole('button', { name: /^Sat 9 Jan/ }).click();
  await expect(page.getByTestId('day-2027-01-09')).toContainText('Step 1');
  await expect(friday).not.toContainText('Step 1');

  // Drag it to today.
  const grip = card.getByRole('button', { name: 'Reorder Step 1' });
  await grip.scrollIntoViewIfNeeded();
  if (info.project.name.startsWith('desktop')) {
    const from = (await grip.boundingBox())!;
    const to = (await day(page).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
  } else {
    await card.getByRole('button', { name: 'Move Step 1' }).click();
    await page.getByRole('dialog', { name: 'Move to another day' }).getByRole('button', { name: /^Wed 6 Jan/ }).click();
  }
  await expect(day(page)).toContainText('Step 1');
  await expect(card).toContainText('30m planned this week');
  await card.screenshot({ path: `playwright-report/screens/week-${info.project.name}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await card.getByRole('button', { name: 'Next week' }).click();
  await expect(card).toContainText('11 Jan to 17 Jan');
  await expect(card).toContainText('0m planned that week');
  await card.getByRole('button', { name: 'This week' }).click();

  // The Tasks page says which day a task is waiting on.
  await card.getByRole('button', { name: 'Add task to Thu 7 Jan' }).click();
  const thursday = page.getByRole('dialog', { name: 'Add to Thursday 7 January' });
  await thursday.getByRole('button', { name: /^Test course/ }).click();
  await thursday.getByRole('button', { name: 'Add Step 2 to Thu 7 Jan' }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.goto('/tasks');
  await page.getByRole('button', { name: /^Test course/ }).click();
  await expect(page.getByRole('button', { name: 'Take Step 2 off Thu 7 Jan' })).toContainText('Thu 7 Jan');
});
