// The page in a real browser: it loads without errors, every file it asks
// for exists, and the main interactions work end to end.
import { expect, test } from '@playwright/test';

test('loads every asset without errors', async ({ page }) => {
  const errors = [];
  const missing = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.hostname === 'localhost' && response.status() >= 400) missing.push(`${response.status()} ${url.pathname}`);
  });
  // Third-party requests (fonts, embeds) are not this test's concern.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());

  await page.goto('/');
  await expect(page).toHaveTitle(/BelvoirCare/);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState('networkidle');

  expect(missing).toEqual([]);
  expect(errors.filter((e) => !/net::ERR_FAILED|Failed to load resource/.test(e))).toEqual([]);
});

test('every in-page link points at something', async ({ page }) => {
  await page.goto('/');
  const broken = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute('href'))
      .filter((href) => href.length > 1 && !document.getElementById(href.slice(1))),
  );
  expect(broken).toEqual([]);
});

test('every local file the page references exists', async ({ page, request }) => {
  await page.goto('/');
  const urls = await page.evaluate(() => {
    const attrs = [...document.querySelectorAll('[src], [href], [srcset]')].flatMap((el) => [
      el.getAttribute('src'),
      el.getAttribute('href'),
      ...(el.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(/\s+/)[0]),
    ]);
    return [...new Set(attrs)].filter((u) => u && !/^(#|[a-z]+:|\/\/)/i.test(u));
  });
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    const response = await request.get(new URL(url, page.url()).href);
    expect(response.status(), url).toBe(200);
  }
});

test('the theme toggle cycles and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.locator('#themeToggle');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await toggle.click(); // system -> light
  await toggle.click(); // light -> dark
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

test('a dialog opens from the footer, traps focus and restores it', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('[data-modal-open="privacyModal"]').first();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('#privacyModal');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-modal-close]')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('the booking form reports missing fields', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bookingForm .form-submit').click();
  await expect(page.locator('[data-error-for="name"]')).toHaveText('Please enter your name.');
  await expect(page.locator('#bookingForm [name="name"]')).toBeFocused();
});

test('the mobile menu opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const toggle = page.locator('#menuToggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
});
