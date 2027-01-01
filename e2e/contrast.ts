import type { Page } from '@playwright/test';

/** Photographs what is behind each visible piece of text and compares its brightest (or darkest) pixel with the text colour. */
export async function contrast(page: Page, selector: string) {
  const texts = await page.locator(selector).evaluateAll((roots) =>
    roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>('*')])
      .filter((el) => !el.closest('svg, :disabled, [aria-disabled=true]'))
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .map((el) => {
        // Measure the words themselves, not the full-width block they sit in.
        const range = document.createRange();
        range.selectNodeContents(el);
        const b = range.getBoundingClientRect();
        const clear = [0.01, 0.25, 0.5, 0.75, 0.99].flatMap((fx) => [0.05, 0.35, 0.65, 0.95].map((fy) => [b.left + b.width * fx, b.top + b.height * fy]))
          .every(([x, y]) => { const hit = document.elementFromPoint(x!, y!); return !!hit && (hit.contains(el) || el.contains(hit)); });
        return { text: el.textContent, clear, color: getComputedStyle(el).color, size: parseFloat(getComputedStyle(el).fontSize),
          box: { x: b.x, y: b.y, width: b.width, height: b.height } };
      })
      .filter((t) => t.clear && t.box.width > 1 && t.box.height > 1));
  const hide = await page.addStyleTag({ content: 'body * { color: transparent !important; border-color: transparent !important; text-decoration: none !important; transition: none !important } svg, canvas { visibility: hidden }' });
  const shot = (await page.screenshot()).toString('base64');
  await hide.evaluate((el) => (el as Element).remove());
  return await page.evaluate(async ({ shot, texts }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    return texts.map((t) => {
      c.clearRect(0, 0, 1, 1);
      c.fillStyle = t.color;
      c.fillRect(0, 0, 1, 1);
      const fg = [...c.getImageData(0, 0, 1, 1).data];
      const d = ctx.getImageData(t.box.x, t.box.y, Math.max(1, t.box.width), Math.max(1, t.box.height)).data;
      let worst = Infinity;
      for (let i = 0; i < d.length; i += 4) {
        const bg = [d[i]!, d[i + 1]!, d[i + 2]!];
        const a = fg[3]! / 255;
        const mixed = bg.map((v, k) => fg[k]! * a + v * (1 - a));
        const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
        worst = Math.min(worst, (hi! + 0.05) / (lo! + 0.05));
      }
      return { text: t.text, needed: t.size >= 24 ? 3 : 4.5, worst: Math.round(worst * 100) / 100 };
    });
  }, { shot, texts });
}
