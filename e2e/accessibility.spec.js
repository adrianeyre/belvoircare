// WCAG 2.2 Level AA with axe-core, in both themes at desktop, phone and
// 320px reflow widths, with the page fully revealed and with each dialog
// open. One test per combination so they spread across CI's shards.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const themes = ['light', 'dark'];
const widths = [1440, 390, 320];
const dialogs = ['privacyModal', 'termsModal', 'cookieModal', 'accessibilityModal'];
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function open(page, theme, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function violations(page, include) {
  const builder = new AxeBuilder({ page }).withTags(tags);
  if (include) builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

for (const theme of themes) {
  for (const width of widths) {
    test(`page, ${theme} theme, ${width}px`, async ({ page }) => {
      await open(page, theme, width);
      expect(await violations(page)).toEqual([]);
    });

    test(`no horizontal scrolling, ${theme} theme, ${width}px`, async ({ page }) => {
      await open(page, theme, width);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  for (const id of dialogs) {
    test(`${id} dialog, ${theme} theme`, async ({ page }) => {
      await open(page, theme, 1440);
      await page.evaluate((dialogId) => document.querySelector(`[data-modal-open="${dialogId}"]`).click(), id);
      await expect(page.locator(`#${id}`)).toBeVisible();
      expect(await violations(page, `#${id}`)).toEqual([]);
    });
  }
}
