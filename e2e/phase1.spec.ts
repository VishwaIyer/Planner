import { expect, test } from '@playwright/test';

function parseRgb(rgbString: string): [number, number, number] {
  const match = rgbString.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) {
    return [0, 0, 0];
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(
  fg: [number, number, number],
  bg: [number, number, number],
): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.describe('Ember 27 — Phase 1 E2E (390x844 & 1440x900)', () => {
  test('renders forge shell, 365 marks, live clock, >=4.5:1 contrast, and zero fake data across all 5 views', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    await expect(page.getByTestId('live-clock-time')).toHaveText(
      /^\d{2}:\d{2}:\d{2}$/,
    );
    await expect(
      page.locator('[data-testid="year-ring-marks"] line[data-day-index]'),
    ).toHaveCount(365);

    // Check WCAG >= 4.5:1 contrast & absence of gradient text
    const styleAudit = await page.evaluate(() => {
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const heading = document.querySelector(
        '[data-testid="selected-day-heading"]',
      )!;
      const muted = document.querySelector('[data-testid="header-live-date"]')!;
      const headingStyle = getComputedStyle(heading);
      const mutedStyle = getComputedStyle(muted);

      const hasGradientText = Array.from(document.querySelectorAll('*')).some(
        (el) => getComputedStyle(el).webkitBackgroundClip === 'text',
      );

      return {
        bodyBg,
        headingColor: headingStyle.color,
        mutedColor: mutedStyle.color,
        hasGradientText,
      };
    });

    expect(styleAudit.hasGradientText).toBe(false);
    const bgRgb = parseRgb(styleAudit.bodyBg);
    const headingRgb = parseRgb(styleAudit.headingColor);
    const mutedRgb = parseRgb(styleAudit.mutedColor);
    expect(contrastRatio(headingRgb, bgRgb)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(mutedRgb, bgRgb)).toBeGreaterThanOrEqual(4.5);

    // Navigate all 5 views via responsive nav
    const viewport = page.viewportSize();
    const isMobile = (viewport?.width ?? 1440) < 768;
    const navPrefix = isMobile ? 'nav-mobile-' : 'nav-desktop-';

    await page.getByTestId(`${navPrefix}roadmaps`).click();
    await expect(
      page.getByRole('heading', { name: 'No roadmaps imported yet' }),
    ).toBeVisible();

    await page.getByTestId(`${navPrefix}trajectory`).click();
    await expect(
      page.getByRole('heading', { name: 'Trajectory arrives in Phase 5' }),
    ).toBeVisible();

    await page.getByTestId(`${navPrefix}resources`).click();
    await expect(
      page.getByRole('heading', { name: 'No roadmap links loaded yet' }),
    ).toBeVisible();

    await page.getByTestId(`${navPrefix}settings`).click();
    await expect(page.getByTestId('replay-new-year-button')).toBeVisible();

    await page.getByTestId(`${navPrefix}today`).click();
    await expect(page.getByTestId('year-ring-svg')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('drags around the Year Ring to scrub 2027 dates live and taps centre to return to today', async ({
    page,
  }) => {
    await page.goto('/');

    // Anchor live today to 2027-03-14 so today is inside 2027
    await page.evaluate(() => {
      window.__EMBER_TEST_CLOCK__?.setClock(2027, 3, 14, 14, 20, 0, 0, true);
    });

    await expect(page.getByTestId('selected-day-iso')).toHaveText('2027-03-14');

    const svg = page.getByTestId('year-ring-svg');
    const box = await svg.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;

    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const ringRadius = box.width * 0.39;

    // Drag from 6 o'clock (~early July) to 9 o'clock (~early October)
    await page.mouse.move(cx, cy + ringRadius);
    await page.mouse.down();
    await expect(page.getByTestId('selected-day-iso')).toHaveText(
      /^2027-07-0[123]$/,
    );

    await page.mouse.move(cx - ringRadius, cy, { steps: 8 });
    await expect(page.getByTestId('selected-day-iso')).toHaveText(
      /^2027-(09-30|10-0[12])$/,
    );
    await page.mouse.up();

    // Tap/click the centre clock to return immediately to today (2027-03-14)
    await page.getByTestId('clock-center-button').click();
    await expect(page.getByTestId('selected-day-iso')).toHaveText('2027-03-14');
  });

  test('handles sleeping-tab wake across midnight and settles finished day into the ring', async ({
    page,
  }) => {
    await page.goto('/');

    await page.evaluate(() => {
      window.__EMBER_TEST_CLOCK__?.setClock(2027, 5, 10, 23, 45, 0, 0, true);
    });
    await expect(page.getByTestId('selected-day-iso')).toHaveText('2027-05-10');

    // Simulate waking tab next morning on 11 May 2027
    await page.evaluate(() => {
      window.__EMBER_TEST_CLOCK__?.simulateWakeAt(2027, 5, 11, 7, 30, 0);
    });

    await expect(page.getByTestId('selected-day-iso')).toHaveText('2027-05-11');
    await expect(page.getByTestId('midnight-rollover-notice')).toContainText(
      '10 May 2027 settled into the ring',
    );
    await expect(
      page.locator('line[data-date="2027-05-11"]'),
    ).toHaveAttribute('data-status', 'today');
  });

  test('runs Replay New Year from Settings, sweeps 365 marks & ignites 1 Jan, and supports Skip', async ({
    page,
  }) => {
    await page.goto('/#settings');

    await page.getByTestId('replay-new-year-button').click();
    await expect(page.getByTestId('new-year-banner')).toBeVisible();
    await expect(page.getByTestId('live-clock-time')).toHaveText(/^23:59:5\d$/);

    // Skip immediately restores normal state
    await page.getByTestId('skip-new-year-button').click();
    await expect(page.getByTestId('new-year-banner')).toHaveCount(0);

    // Verify 00:00 celebration sweep & 1 January ignition state
    await page.evaluate(() => {
      window.__EMBER_TEST_CLOCK__?.setClock(2027, 1, 1, 0, 0, 6, 200, true);
    });
    await expect(page.getByTestId('new-year-banner')).toContainText(
      'Happy 2027',
    );
    // Mark 0 (1 Jan 2027) is brightly ignited (#FFB067)
    await expect(
      page.locator('line[data-date="2027-01-01"]'),
    ).toHaveAttribute('stroke', '#FFB067');
  });
});
